import { gql } from "@apollo/client";
import type { TypedDocumentNode } from "@apollo/client";

// A license or medical document. There is no address in it on purpose: the
// content is only available through downloadPrivateFile (lib/files.ts).
export interface PrivateFile {
	_id: string;
	fileName: string;
	fileSize: number;
}

export const PRIVATE_FILE_FIELDS = gql`
	fragment PrivateFileFields on PrivateFile {
		_id
		fileName
		fileSize
	}
`;

export const DELETE_FILE: TypedDocumentNode<{ deleteFile: boolean }, { fileId: string }> = gql`
	mutation DeleteFile($fileId: String!) {
		deleteFile(fileId: $fileId)
	}
`;

export const GET_MY_LICENSES: TypedDocumentNode<
	{ getMyClinic: { _id: string; licenses: PrivateFile[] } },
	Record<string, never>
> = gql`
	query GetMyLicenses {
		getMyClinic {
			_id
			licenses {
				...PrivateFileFields
			}
		}
	}
	${PRIVATE_FILE_FIELDS}
`;
