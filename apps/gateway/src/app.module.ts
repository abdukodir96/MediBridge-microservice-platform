import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { GraphQLModule } from '@nestjs/graphql';
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { MemberResolver } from './member/member.resolver';
import { ThrottlerModule } from '@nestjs/throttler';
import { GatewayAuthGuard } from './auth/gateway-auth.guard';
import { GqlThrottlerGuard } from './auth/gql-throttler.guard';
import { formatGraphqlError } from './libs/graphql-error';

@Module({
	imports: [
		ConfigModule.forRoot({ isGlobal: true }),

		// Per-IP request limit. Core skips its own limit for TCP calls, so
		// without this one the Gateway would be an unlimited way in.
		ThrottlerModule.forRoot([{ ttl: 60_000, limit: 60 }]),

		// GraphQL — talks to the client
		GraphQLModule.forRoot<ApolloDriverConfig>({
			driver: ApolloDriver,
			playground: process.env.NODE_ENV !== 'production',
			introspection: process.env.NODE_ENV !== 'production',
			autoSchemaFile: true,
			context: ({ req }) => ({ req }),
			formatError: formatGraphqlError,
		}),

		// TCP client — talks to Core
		ClientsModule.register([
			{
				name: 'CORE_SERVICE',
				transport: Transport.TCP,
				options: {
					host: process.env.CORE_TCP_HOST || 'localhost',
					port: Number(process.env.CORE_TCP_PORT) || 3002,
				},
			},
		]),
	],
	providers: [
		MemberResolver,
		GatewayAuthGuard,
		{ provide: APP_GUARD, useClass: GqlThrottlerGuard },
	],
})
export class AppModule {}
