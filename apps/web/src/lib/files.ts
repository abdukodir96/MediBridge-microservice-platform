import { apolloClient } from "@/lib/apollo";
import { GRAPHQL_URL } from "@/lib/graphql/endpoint";
import { errorCode, isLoginRequired, isServerError } from "@/lib/graphql/errors";
import { DELETE_FILE, type PrivateFile } from "@/lib/graphql/files";

// Core checks all of this again, see its src/libs/file-limits.ts and file-type.ts
export const MAX_FILES = 5; // per booking and per clinic
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const FILE_TYPES = ["application/pdf", "image/jpeg", "image/png"];

export type FilePurpose = "CLINIC_LICENSE" | "MEDICAL_DOCUMENT";

// Next to /graphql on the same server
const FILES_URL = GRAPHQL_URL.replace(/\/graphql\/?$/, "/files");

class FileRequestError extends Error {
	constructor(
		public readonly status: number,
		public readonly code?: string,
	) {
		super(`File request failed (${status})`);
	}
}

// The login goes in a header and never in the address: addresses end up in
// browser histories and server logs
async function requestFile(path: string, init: RequestInit = {}): Promise<Response> {
	const token = localStorage.getItem("accessToken");
	const response = await fetch(`${FILES_URL}${path}`, {
		...init,
		headers: token ? { authorization: `Bearer ${token}` } : {},
		cache: "no-store",
	});
	if (response.ok) return response;
	const body = (await response.json().catch(() => null)) as { code?: string } | null;
	throw new FileRequestError(response.status, body?.code);
}

export async function uploadPrivateFile(file: File, purpose: FilePurpose): Promise<PrivateFile> {
	const form = new FormData();
	form.append("filePurpose", purpose);
	form.append("fileName", file.name);
	form.append("file", file);
	const response = await requestFile("", { method: "POST", body: form });
	return (await response.json()) as PrivateFile;
}

export async function downloadPrivateFile({ _id, fileName }: PrivateFile): Promise<void> {
	const content = await (await requestFile(`/${_id}`)).blob();
	// Saved, not opened: a page made from it would run with this site's rights
	const url = URL.createObjectURL(new Blob([content], { type: "application/octet-stream" }));
	const link = document.createElement("a");
	link.href = url;
	link.download = fileName;
	document.body.append(link);
	link.click();
	link.remove();
	setTimeout(() => URL.revokeObjectURL(url), 60_000); // Safari reads it late
}

export async function deletePrivateFile(file: PrivateFile): Promise<void> {
	await apolloClient.mutate({ mutation: DELETE_FILE, variables: { fileId: file._id } });
	// Takes it out of every list that shows it
	apolloClient.cache.evict({
		id: apolloClient.cache.identify({ __typename: "PrivateFile", _id: file._id }),
	});
	apolloClient.cache.gc();
}

export type FileErrorKey =
	| "type"
	| "size"
	| "limit"
	| "tooMany"
	| "expired"
	| "unverified"
	| "unavailable"
	| "missing"
	| "gone"
	| "network"
	| "generic";

const KEY_BY_CODE: Record<string, FileErrorKey> = {
	EMAIL_NOT_VERIFIED: "unverified",
	FILE_LIMIT: "limit",
	FILE_NOT_FOUND: "missing",
	FILE_TYPE: "type",
	FILE_UNAVAILABLE: "gone",
	STORAGE_UNAVAILABLE: "unavailable",
	TOO_MANY_REQUESTS: "tooMany",
};
const KEY_BY_STATUS: Record<number, FileErrorKey> = { 401: "expired", 413: "size", 429: "tooMany" };

// Which text of `files.errors` explains a failed upload, download or removal
export function fileErrorKey(error: unknown): FileErrorKey {
	if (error instanceof FileRequestError) {
		return KEY_BY_CODE[error.code ?? ""] ?? KEY_BY_STATUS[error.status] ?? "generic";
	}
	if (!isServerError(error)) return "network";
	if (isLoginRequired(error)) return "expired";
	return KEY_BY_CODE[errorCode(error) ?? ""] ?? "generic";
}

export const formatFileSize = (bytes: number): string =>
	bytes < 1024 * 1024
		? `${Math.max(1, Math.round(bytes / 1024))} KB`
		: `${(bytes / 1024 / 1024).toFixed(1)} MB`;
