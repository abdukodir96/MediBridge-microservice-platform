import { ArgumentsHost, Catch, ExceptionFilter } from '@nestjs/common';
import type { Response } from 'express';
import { GraphQLError } from 'graphql';

const HTTP_STATUS: Record<string, number> = {
	EMAIL_NOT_VERIFIED: 403,
	FILE_LIMIT: 409,
	FILE_NOT_FOUND: 404,
	FILE_TYPE: 415,
	STORAGE_UNAVAILABLE: 503,
	TOO_MANY_REQUESTS: 429,
};

// For REST routes that share services and guards with the GraphQL API: turns
// accountError() and fileError() into a normal HTTP answer with their code
@Catch(GraphQLError)
export class ErrorCodeFilter implements ExceptionFilter {
	catch(error: GraphQLError, host: ArgumentsHost): void {
		const code = String(error.extensions.code);
		host
			.switchToHttp()
			.getResponse<Response>()
			.status(HTTP_STATUS[code] ?? 400)
			.json({ code, message: error.message });
	}
}
