import { GraphQLFormattedError } from 'graphql';

type OriginalError = { message?: string | string[]; statusCode?: number };

// Decides what an error looks like to the client:
// - validation errors: the actual reasons instead of "Bad Request Exception"
// - deliberate errors (HttpException, GraphQLError): unchanged
// - anything unexpected: a generic message in production, because the raw one
//   can carry queries, hosts or file paths. The full text goes to the log.
export const formatGraphqlError = (
	formatted: GraphQLFormattedError,
): GraphQLFormattedError => {
	const original = formatted.extensions?.originalError as
		| OriginalError
		| undefined;
	if (Array.isArray(original?.message)) {
		return { ...formatted, message: original.message.join(', ') };
	}

	const unexpected =
		formatted.extensions?.code === 'INTERNAL_SERVER_ERROR' && !original;
	if (unexpected && process.env.NODE_ENV === 'production') {
		console.log('Error, GraphQL:', formatted.message);
		return {
			message: 'Internal server error',
			path: formatted.path,
			extensions: { code: 'INTERNAL_SERVER_ERROR' },
		};
	}
	return formatted;
};
