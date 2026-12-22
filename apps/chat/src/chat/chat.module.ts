import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { ChatGateway } from './chat.gateway';
import { ChatService } from './chat.service';
import ChatRoomSchema from '../libs/schema/chat-room.model';
import MessageSchema from '../libs/schema/message.model';
import { getJwtSecret } from '../libs/config';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: 'ChatRoom', schema: ChatRoomSchema },
      { name: 'Message', schema: MessageSchema },
    ]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: getJwtSecret(config.get<string>('JWT_SECRET')),
        verifyOptions: { algorithms: ['HS256'] },
      }),
    }),
    // TCP client — talks to Core, to check the caller's account and to read
    // member data when a room is created. Async, so CORE_TCP_* values that
    // come from a .env file are already loaded when they are read.
    ClientsModule.registerAsync([
      {
        name: 'CORE_SERVICE',
        imports: [ConfigModule],
        inject: [ConfigService],
        useFactory: (config: ConfigService) => ({
          transport: Transport.TCP,
          options: {
            host: config.get<string>('CORE_TCP_HOST') || 'localhost',
            port: Number(config.get<string>('CORE_TCP_PORT')) || 3002,
          },
        }),
      },
    ]),
  ],
  providers: [ChatGateway, ChatService],
})
export class ChatModule {}
