import { CombinedGraphQLErrors } from "@apollo/client/errors";

// The server answered, but not with data (as opposed to being unreachable)
export const isServerError = (error: unknown): boolean => CombinedGraphQLErrors.is(error);

// Missing, expired or revoked token
export const isLoginRequired = (error: unknown): boolean =>
	CombinedGraphQLErrors.is(error) &&
	error.errors.some((item) => item.extensions?.code === "UNAUTHENTICATED");
