import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
  OnGatewayConnection,
  OnGatewayInit,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { isValidObjectId } from 'mongoose';
import { ChatService } from './chat.service';
import { isAllowedOrigin } from '../libs/config';

// socket.io's 4th generic param types `socket.data` — this is the identity
// the handshake middleware attaches after checking the token, read by every
// handler below instead of re-verifying per message.
interface AuthedSocketData {
  memberId: string;
  memberType: string;
}
type AuthedSocket = Socket<any, any, any, AuthedSocketData>;

const MAX_MESSAGE_LENGTH = 2000;

// Per-member send limit. Every message is stored and may trigger a paid AI
// translation call, so an unlimited loop costs both disk and money.
const MESSAGE_WINDOW_MS = 10_000;
const MAX_MESSAGES_PER_WINDOW = 20;

// The handshake checks a login only once, but a connection can stay open for
// days. Checked again this often, so a password reset also ends open chats.
const LOGIN_CHECK_INTERVAL_MS = 60_000;

// Payloads come straight from the client. Ids MUST be checked to be plain
// strings before they reach a query: an object such as { $gte: "..." } would
// be run by MongoDB as an operator and match other members' rooms/messages.
const isId = (value: unknown): value is string =>
  typeof value === 'string' && value.length === 24 && isValidObjectId(value);

@WebSocketGateway({
  cors: {
    origin: (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => callback(null, isAllowedOrigin(origin)),
  },
  maxHttpBufferSize: 16 * 1024, // a message is at most 2000 characters
})
export class ChatGateway implements OnGatewayInit, OnGatewayConnection {
  @WebSocketServer()
  server!: Server;

  private readonly sendWindows = new Map<
    string,
    { startedAt: number; count: number }
  >();

  constructor(private readonly chatService: ChatService) {}

  // HANDSHAKE AUTH: runs before the connection is accepted, so no message
  // handler can ever run for a socket that is not authenticated yet.
  afterInit(server: Server) {
    server.use((client: AuthedSocket, next) => {
      this.chatService
        .authenticate(client.handshake.auth?.token)
        .then((member) => {
          client.data.memberId = String(member._id);
          client.data.memberType = member.memberType;
          next();
        })
        .catch(() => next(new Error('Unauthorized')));
    });
  }

  handleConnection(client: AuthedSocket) {
    const timer = setInterval(() => {
      void this.chatService
        .hasLoginEnded(client.handshake.auth?.token)
        .then((ended) => ended && client.disconnect(true));
    }, LOGIN_CHECK_INTERVAL_MS);
    client.once('disconnect', () => clearInterval(timer));
  }

  private isSendingTooFast(memberId: string): boolean {
    const now = Date.now();
    const current = this.sendWindows.get(memberId);
    if (!current || now - current.startedAt > MESSAGE_WINDOW_MS) {
      // Drop finished windows so the map can't grow forever
      if (this.sendWindows.size > 1000) {
        for (const [id, window] of this.sendWindows) {
          if (now - window.startedAt > MESSAGE_WINDOW_MS) {
            this.sendWindows.delete(id);
          }
        }
      }
      this.sendWindows.set(memberId, { startedAt: now, count: 1 });
      return false;
    }
    current.count++;
    return current.count > MAX_MESSAGES_PER_WINDOW;
  }

  // Join a room (a socket.io room — used for real-time delivery)
  @SubscribeMessage('joinRoom')
  async handleJoinRoom(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() data: { roomId: string },
  ) {
    if (!isId(data?.roomId)) {
      return { status: 'error', message: 'Invalid room id' };
    }

    // ACCESS: is this member part of the room? ChatService throws
    // NotFound/Forbidden (HTTP exceptions) — those aren't WsException, so
    // NestJS's default WS filter would turn them into "Internal server
    // error" and send it on a separate "exception" event (the ack would
    // never fire). Catch here instead and return the real message via ack.
    try {
      await this.chatService.assertRoomAccess(
        data.roomId,
        client.data.memberId,
        client.data.memberType,
      );
    } catch (err) {
      return { status: 'error', message: (err as Error).message };
    }

    client.join(data.roomId); // joined the socket.io room
    const messages = await this.chatService.getRoomMessages(data.roomId);
    // NOTE: the returned object must NOT have an "event" key — the NestJS
    // socket.io adapter treats a {event, data} shaped response as the
    // WsResponse pattern and does socket.emit(response.event, response.data)
    // instead of calling the ack (bindMessageHandlers, io-adapter.js).
    // Using "status" here avoids that collision.
    return { status: 'roomJoined', messages: messages.reverse() }; // oldest → newest
  }

  // Send a message
  @SubscribeMessage('sendMessage')
  async handleSendMessage(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() data: { roomId: string; text: string },
  ) {
    if (!isId(data?.roomId)) {
      return { status: 'error', message: 'Invalid room id' };
    }
    if (
      typeof data.text !== 'string' ||
      !data.text.trim() ||
      data.text.length > MAX_MESSAGE_LENGTH
    ) {
      return { status: 'error', message: 'Invalid message text' };
    }
    if (this.isSendingTooFast(client.data.memberId)) {
      return {
        status: 'error',
        message: 'You are sending messages too fast, please slow down',
      };
    }

    let room: Awaited<ReturnType<ChatService['assertRoomAccess']>>;
    try {
      room = await this.chatService.assertRoomAccess(
        data.roomId,
        client.data.memberId,
        client.data.memberType,
      );
    } catch (err) {
      return { status: 'error', message: (err as Error).message };
    }

    const message = await this.chatService.saveMessage(
      data.roomId,
      client.data.memberId,
      data.text.trim(),
    );

    // REAL-TIME: broadcast to everyone in the room (including the sender,
    // as a delivery confirmation)
    this.server.to(data.roomId).emit('newMessage', message);

    // Translation is best-effort and runs in the background — the message
    // above is already sent and visible. Deliberately not awaited: a slow
    // or unreachable AI service must never add latency to sending a
    // message. If it succeeds, a follow-up event patches it in place.
    this.chatService
      .translateMessage(room, message)
      .then((updated) => {
        if (updated) {
          this.server.to(data.roomId).emit('messageTranslated', updated);
        }
      })
      .catch(() => {
        // translateMessage already swallows its own errors — this guard
        // just ensures a future change there can't produce an unhandled
        // rejection in the gateway.
      });

    return { status: 'sent', messageId: String(message._id) };
  }

  // Open/find a room (a patient wants to talk to a clinic owner)
  @SubscribeMessage('openRoom')
  async handleOpenRoom(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody()
    data: { patientId: string; clinicOwnerId: string; bookingId?: string },
  ) {
    if (
      !isId(data?.patientId) ||
      !isId(data.clinicOwnerId) ||
      (data.bookingId != null && !isId(data.bookingId))
    ) {
      return { status: 'error', message: 'Invalid room participants' };
    }
    // Only the patient side can start a conversation, and only as themselves
    if (
      client.data.memberType !== 'PATIENT' ||
      client.data.memberId !== data.patientId
    ) {
      return { status: 'error', message: 'Only patients can open this chat' };
    }

    try {
      const room = await this.chatService.findOrCreateRoom(
        data.patientId,
        data.clinicOwnerId,
        data.bookingId,
      );
      return { status: 'roomOpened', roomId: String(room._id) };
    } catch (err) {
      return { status: 'error', message: (err as Error).message };
    }
  }

  // Open/find the admin-support room for a clinic (ADMIN only)
  @SubscribeMessage('openAdminRoom')
  async handleOpenAdminRoom(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() data: { clinicOwnerId: string },
  ) {
    if (client.data.memberType !== 'ADMIN') {
      return { status: 'error', message: 'Only admins can open support rooms' };
    }
    if (!isId(data?.clinicOwnerId)) {
      return { status: 'error', message: 'Invalid clinic owner id' };
    }
    try {
      const room = await this.chatService.findOrCreateAdminRoom(
        client.data.memberId,
        data.clinicOwnerId,
      );
      return { status: 'roomOpened', roomId: String(room._id) };
    } catch (err) {
      return { status: 'error', message: (err as Error).message };
    }
  }

  // A member's room list (as patient, clinic owner, or admin)
  @SubscribeMessage('getMyRooms')
  async handleGetMyRooms(@ConnectedSocket() client: AuthedSocket) {
    try {
      const rooms = await this.chatService.getMyRooms(
        client.data.memberId,
        client.data.memberType,
      );
      return { status: 'ok', rooms };
    } catch (err) {
      return {
        status: 'error',
        message: (err as { message?: string }).message,
      };
    }
  }
}
