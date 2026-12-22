import { HttpException, ServiceUnavailableException } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { GraphQLError } from 'graphql';
import { firstValueFrom, timeout } from 'rxjs';

const CORE_TIMEOUT_MS = 10_000;

// Mirrors RpcErrorPayload in Core (libs/filters/rpc-error.filter.ts)
type CoreError = {
	statusCode?: number;
	message?: string | string[];
	code?: string;
	requiresCaptcha?: boolean;
};

// Sends one request to Core and turns its error back into one the client can
// read. Without a statusCode the error isn't from Core's code at all (refused
// connection, timeout), so the client only learns that it is unavailable.
export const sendToCore = async <T>(
	client: ClientProxy,
	cmd: string,
	payload: unknown,
): Promise<T> => {
	try {
		return await firstValueFrom(
			client.send<T>({ cmd }, payload).pipe(timeout(CORE_TIMEOUT_MS)),
		);
	} catch (err) {
		const error = err as CoreError;
		if (!error?.statusCode) {
			console.log(`Error, ${cmd}:`, error?.message);
			throw new ServiceUnavailableException('Core service is unavailable');
		}
		const message = Array.isArray(error.message)
			? error.message.join(', ')
			: (error.message ?? 'Request failed');
		// Only GraphQLErrors carry a code; the web app reacts to it
		if (error.code) {
			throw new GraphQLError(message, {
				extensions: {
					code: error.code,
					...(error.requiresCaptcha && { requiresCaptcha: true }),
				},
			});
		}
		throw new HttpException(message, error.statusCode);
	}
};
