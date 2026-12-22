import { GraphQLError } from 'graphql';

// Like account-error.ts: the web app picks its translated text by the code
export type FileErrorCode =
	| 'FILE_LIMIT'
	| 'FILE_NOT_FOUND'
	| 'FILE_TYPE'
	| 'FILE_UNAVAILABLE'
	| 'STORAGE_UNAVAILABLE';

const MESSAGES: Record<FileErrorCode, string> = {
	FILE_LIMIT: 'You have too many files here. Remove one first',
	FILE_NOT_FOUND: 'File not found',
	FILE_TYPE: 'Only PDF, JPG and PNG files are allowed',
	FILE_UNAVAILABLE: 'A document is no longer available. Please add it again',
	STORAGE_UNAVAILABLE: 'Files are not available right now',
};

export const fileError = (code: FileErrorCode): GraphQLError =>
	new GraphQLError(MESSAGES[code], { extensions: { code } });
