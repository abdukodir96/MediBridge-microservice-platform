import { gql } from "@apollo/client";
import type { TypedDocumentNode } from "@apollo/client";
import type { MemberLang } from "@/lib/graphql/clinics";

// Always answers true, whether or not the address has an account
export const REQUEST_PASSWORD_RESET: TypedDocumentNode<
	{ requestPasswordReset: boolean },
	{ input: { memberEmail: string; memberLang: MemberLang } }
> = gql`
	mutation RequestPasswordReset($input: RequestPasswordResetInput!) {
		requestPasswordReset(input: $input)
	}
`;

export const RESET_PASSWORD: TypedDocumentNode<
	{ resetPassword: boolean },
	{ input: { token: string; memberPassword: string } }
> = gql`
	mutation ResetPassword($input: ResetPasswordInput!) {
		resetPassword(input: $input)
	}
`;

export const VERIFY_EMAIL: TypedDocumentNode<
	{ verifyEmail: boolean },
	{ input: { token: string } }
> = gql`
	mutation VerifyEmail($input: VerifyEmailInput!) {
		verifyEmail(input: $input)
	}
`;

export const RESEND_VERIFICATION_EMAIL: TypedDocumentNode<
	{ resendVerificationEmail: boolean },
	Record<string, never>
> = gql`
	mutation ResendVerificationEmail {
		resendVerificationEmail
	}
`;

export const GET_EMAIL_STATUS: TypedDocumentNode<
	{ getMyProfile: { _id: string; memberEmail: string; emailConfirmationRequired: boolean } },
	Record<string, never>
> = gql`
	query GetEmailStatus {
		getMyProfile {
			_id
			memberEmail
			emailConfirmationRequired
		}
	}
`;
