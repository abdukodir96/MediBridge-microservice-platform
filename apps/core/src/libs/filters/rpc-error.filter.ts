import { Catch, HttpException, RpcExceptionFilter } from '@nestjs/common';
import { GraphQLError } from 'graphql';
import { Observable, throwError } from 'rxjs';

// Wire format of an error sent back over TCP
export interface RpcErrorPayload {
	statusCode: number;
	message: string | string[];
	code?: string; // set on errors the web app reacts to, see account-error.ts
	requiresCaptcha?: boolean;
}

const toPayload = (exception: unknown): RpcErrorPayload => {
	if (exception instanceof HttpException) {
		const response = exception.getResponse();
		const message =
			typeof response === 'object' && 'message' in response
				? (response.message as string | string[])
				: exception.message;
		return { statusCode: exception.getStatus(), message };
	}
	if (exception instanceof GraphQLError) {
		return {
			statusCode: 400,
			message: exception.message,
			code: exception.extensions.code as string | undefined,
			requiresCaptcha: exception.extensions.requiresCaptcha === true,
		};
	}
	// Anything unexpected may carry internals (queries, hosts) — log it here,
	// send only a generic message.
	console.log('Error, RPC:', (exception as Error)?.message);
	return { statusCode: 500, message: 'Internal server error' };
};

// Nest turns every non-RpcException thrown in a TCP handler into a bare
// "Internal server error", so without this the Gateway can't tell a wrong
// password from a crash. The caller maps statusCode back to an HTTP error.
@Catch()
export class RpcErrorFilter implements RpcExceptionFilter {
	catch(exception: unknown): Observable<never> {
		return throwError(() => toPayload(exception));
	}
}
