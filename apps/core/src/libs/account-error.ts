import { GraphQLError } from 'graphql';

// Errors the web app shows its own translated text for. It goes by the code,
// never by the English message. GraphQLError because only its `extensions`
// reach the client unchanged (same reason as the captcha error in
// MemberService).
export type AccountErrorCode =
	| 'EMAIL_NOT_VERIFIED'
	| 'LINK_INVALID'
	| 'MAIL_UNAVAILABLE'
	| 'TOO_MANY_REQUESTS'
	| 'WRONG_PASSWORD';

const MESSAGES: Record<AccountErrorCode, string> = {
	EMAIL_NOT_VERIFIED: 'Please confirm your email address first',
	LINK_INVALID: 'This link has expired or was already used',
	MAIL_UNAVAILABLE: 'Email is not available right now',
	TOO_MANY_REQUESTS: 'Too many requests. Please try again later',
	WRONG_PASSWORD: 'The current password is not correct',
};

export const accountError = (code: AccountErrorCode): GraphQLError =>
	new GraphQLError(MESSAGES[code], { extensions: { code } });
