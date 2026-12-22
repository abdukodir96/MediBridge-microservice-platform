import { EventEmitter } from 'events';
import { ChatGateway } from './chat.gateway';
import { ChatService } from './chat.service';

const ME = 'a'.repeat(24);
const OTHER = 'b'.repeat(24);

describe('ChatGateway', () => {
  const service = {
    assertRoomAccess: jest.fn(),
    getRoomMessages: jest.fn(),
    findOrCreateRoom: jest.fn(),
    saveMessage: jest.fn(),
    translateMessage: jest.fn(),
    hasLoginEnded: jest.fn(),
  };
  const client = (memberType = 'PATIENT') =>
    ({ data: { memberId: ME, memberType }, join: jest.fn() }) as never;
  let gateway: ChatGateway;

  beforeEach(() => {
    jest.resetAllMocks();
    gateway = new ChatGateway(service as unknown as ChatService);
    gateway.server = { to: () => ({ emit: jest.fn() }) } as never;
  });

  // { $gte: "<own room>" } used to return the messages of every later room
  it.each([{ $gte: OTHER }, { $in: [OTHER] }, null, undefined, 1, 'short'])(
    'never queries with a room id that is not a plain id (%p)',
    async (roomId) => {
      const data = { roomId: roomId as string, text: 'hi' };
      await expect(gateway.handleJoinRoom(client(), data)).resolves.toEqual({
        status: 'error',
        message: 'Invalid room id',
      });
      await expect(gateway.handleSendMessage(client(), data)).resolves.toEqual({
        status: 'error',
        message: 'Invalid room id',
      });
      expect(service.assertRoomAccess).not.toHaveBeenCalled();
      expect(service.getRoomMessages).not.toHaveBeenCalled();
    },
  );

  it('lets only the patient themselves open a clinic chat', async () => {
    const asOther = { patientId: OTHER, clinicOwnerId: ME };
    const asMe = { patientId: ME, clinicOwnerId: OTHER };
    expect(await gateway.handleOpenRoom(client(), asOther)).toMatchObject({
      status: 'error',
    });
    expect(await gateway.handleOpenRoom(client('CLINIC'), asMe)).toMatchObject({
      status: 'error',
    });
    expect(service.findOrCreateRoom).not.toHaveBeenCalled();

    service.findOrCreateRoom.mockResolvedValue({ _id: 'room' });
    expect(await gateway.handleOpenRoom(client(), asMe)).toEqual({
      status: 'roomOpened',
      roomId: 'room',
    });
  });

  it('stops a member who floods a room', async () => {
    service.assertRoomAccess.mockResolvedValue({});
    service.saveMessage.mockResolvedValue({ _id: 'message' });
    service.translateMessage.mockResolvedValue(null);
    const send = () =>
      gateway.handleSendMessage(client(), { roomId: OTHER, text: 'hi' });
    for (let i = 0; i < 20; i++) {
      expect(await send()).toMatchObject({ status: 'sent' });
    }
    expect(await send()).toMatchObject({ status: 'error' });
  });

  it('closes an open connection once its login has ended', async () => {
    jest.useFakeTimers();
    const socket = Object.assign(new EventEmitter(), {
      handshake: { auth: { token: 'token' } },
      disconnect: jest.fn(),
    });
    gateway.handleConnection(socket as never);

    service.hasLoginEnded.mockResolvedValue(false);
    await jest.advanceTimersByTimeAsync(60_000);
    expect(socket.disconnect).not.toHaveBeenCalled();

    service.hasLoginEnded.mockResolvedValue(true);
    await jest.advanceTimersByTimeAsync(60_000);
    expect(socket.disconnect).toHaveBeenCalledWith(true);

    socket.emit('disconnect');
    expect(jest.getTimerCount()).toBe(0);
    jest.useRealTimers();
  });
});
