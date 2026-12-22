import { CombinedGraphQLErrors } from "@apollo/client/errors";

// The server answered, but not with data (as opposed to being unreachable)
export const isServerError = (error: unknown): boolean => CombinedGraphQLErrors.is(error);

// The `extensions.code` Core gives errors the UI reacts to (account-error.ts)
export const errorCode = (error: unknown): string | undefined =>
	CombinedGraphQLErrors.is(error)
		? (error.errors[0]?.extensions?.code as string | undefined)
		: undefined;

// Which text of `auth.errors` explains a failed password or email request
export const accountErrorKey = (error: unknown) => {
	if (!isServerError(error)) return "network";
	switch (errorCode(error)) {
		case "LINK_INVALID":
			return "linkInvalid";
		case "MAIL_UNAVAILABLE":
			return "mailUnavailable";
		case "EMAIL_NOT_VERIFIED":
			return "notVerified";
		case "TOO_MANY_REQUESTS":
			return "tooMany";
	}
	// The per-minute limit has no code of its own
	return (error as Error).message.includes("Too Many Requests") ? "tooMany" : "generic";
};

// Missing, expired or revoked token
export const isLoginRequired = (error: unknown): boolean =>
	CombinedGraphQLErrors.is(error) &&
	error.errors.some((item) => item.extensions?.code === "UNAUTHENTICATED");
