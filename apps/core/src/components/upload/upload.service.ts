import { Injectable } from '@nestjs/common';
import { v2 as cloudinary } from 'cloudinary';
import { Readable } from 'stream';
import type { ReadableStream } from 'stream/web';
import { UploadSignatureResponse } from '../../libs/dto/upload/upload';

// Private documents are "raw" files, which Cloudinary stores as they are, of
// the type "authenticated", which it only gives out for a signed request.
const PRIVATE_FILE = { resource_type: 'raw', type: 'authenticated' } as const;
const PRIVATE_FOLDER = 'medibridge/private';
const PRIVATE_LINK_SECONDS = 60;
const TIMEOUT_MS = 30_000;

// This is deliberately the ONLY file in the app that talks to Cloudinary
// directly — every caller (the resolver, and eventually other services)
// goes through createUploadSignature()'s method signature, not Cloudinary's
// SDK. Swapping providers later (e.g. to S3) means rewriting this file's
// internals only.
@Injectable()
export class UploadService {
	constructor() {
		cloudinary.config({
			cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
			api_key: process.env.CLOUDINARY_API_KEY,
			api_secret: process.env.CLOUDINARY_API_SECRET,
		});
	}

	// Generates a short-lived signature so the frontend can upload directly
	// to Cloudinary — the API secret never leaves this server.
	public createUploadSignature(folder: string): UploadSignatureResponse {
		const timestamp = Math.round(Date.now() / 1000);

		// Cloudinary computes the signature from exactly these params — the
		// frontend's upload request must send the SAME params back, or
		// Cloudinary rejects it as a signature mismatch.
		const signature = cloudinary.utils.api_sign_request(
			{ timestamp, folder },
			process.env.CLOUDINARY_API_SECRET as string,
		);

		return {
			signature,
			timestamp,
			apiKey: process.env.CLOUDINARY_API_KEY as string,
			cloudName: process.env.CLOUDINARY_CLOUD_NAME as string,
			folder,
		};
	}

	public get configured(): boolean {
		const { cloud_name, api_key, api_secret } = cloudinary.config();
		return Boolean(cloud_name && api_key && api_secret);
	}

	// Licenses and medical documents. Unlike the images above, their content
	// passes through Core in both directions: a browser never gets an address
	// or a signature for them, so there is no link that could be passed on.
	public async savePrivateFile(key: string, content: Buffer): Promise<void> {
		await new Promise<void>((resolve, reject) => {
			cloudinary.uploader
				.upload_stream(
					{
						...PRIVATE_FILE,
						public_id: `${PRIVATE_FOLDER}/${key}`,
						overwrite: false,
						timeout: TIMEOUT_MS,
					},
					(error) => {
						if (error) reject(new Error(error.message));
						else resolve();
					},
				)
				.end(content);
		});
	}

	// Asks Cloudinary's API and not its CDN, which would keep a copy
	public async openPrivateFile(key: string): Promise<Readable> {
		const link = cloudinary.utils.private_download_url(
			`${PRIVATE_FOLDER}/${key}`,
			'',
			{
				...PRIVATE_FILE,
				expires_at: Math.round(Date.now() / 1000) + PRIVATE_LINK_SECONDS,
			},
		);
		// Limits the wait for an answer only: a slow connection may need longer
		// for the content itself
		const abort = new AbortController();
		const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
		try {
			const response = await fetch(link, { signal: abort.signal });
			if (!response.ok || !response.body) {
				await response.body?.cancel();
				throw new Error(`The file storage answered ${response.status}`);
			}
			return Readable.fromWeb(response.body as ReadableStream);
		} finally {
			clearTimeout(timer);
		}
	}

	// A file that is already gone counts as deleted
	public async deletePrivateFile(key: string): Promise<void> {
		const { result } = (await cloudinary.uploader.destroy(
			`${PRIVATE_FOLDER}/${key}`,
			{ ...PRIVATE_FILE, invalidate: true },
		)) as { result: string };
		if (result !== 'ok' && result !== 'not found') {
			throw new Error(`The file storage answered "${result}"`);
		}
	}
}
