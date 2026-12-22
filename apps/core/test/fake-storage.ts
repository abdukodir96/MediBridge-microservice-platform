// Stands in for Cloudinary in the tests: a small server with the three calls
// UploadService makes for private files. It checks the signature and the
// expiry of every request, as Cloudinary does, and keeps the files in memory.
import { createHash } from 'crypto';
import { createServer, IncomingMessage, Server } from 'http';
import { AddressInfo } from 'net';

export const STORAGE_SECRET = 'storage-secret';
const PREFIX = '/v1_1/test-cloud/raw/';

const sign = (params: Map<string, string>): string => {
	const text = [...params]
		.filter(([key, value]) => value && !['api_key', 'signature'].includes(key))
		.map(([key, value]) => `${key}=${value.replaceAll('&', '%26')}`)
		.sort()
		.join('&');
	return createHash('sha1')
		.update(text + STORAGE_SECRET)
		.digest('hex');
};

const read = async (req: IncomingMessage): Promise<Buffer> => {
	const chunks: Buffer[] = [];
	for await (const chunk of req) chunks.push(chunk as Buffer);
	return Buffer.concat(chunks);
};

export class FakeStorage {
	public readonly files = new Map<string, Buffer>(); // "type/public_id"
	public readonly links: string[] = []; // every download link that was used
	public down = false;
	private server: Server;

	public async start(port = 0): Promise<string> {
		this.server = createServer((req, res) => {
			void this.answer(req).then(({ status, body }) => {
				res.statusCode = status;
				res.end(Buffer.isBuffer(body) ? body : JSON.stringify(body));
			});
		});
		await new Promise<void>((resolve) =>
			this.server.listen(port, '127.0.0.1', resolve),
		);
		return `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
	}

	public async stop(): Promise<void> {
		this.server.closeAllConnections();
		await new Promise((resolve) => this.server.close(resolve));
	}

	private async answer(
		req: IncomingMessage,
	): Promise<{ status: number; body: object | Buffer }> {
		const body = await read(req);
		if (this.down) return { status: 500, body: { error: { message: 'down' } } };
		const url = new URL(req.url ?? '', 'http://storage');
		const action = url.pathname.replace(PREFIX, '');

		const params = new Map<string, string>(url.searchParams);
		let content = Buffer.alloc(0);
		if (req.method === 'POST') {
			const form = await new Response(new Uint8Array(body), {
				headers: { 'content-type': req.headers['content-type'] ?? '' },
			}).formData();
			for (const [key, value] of form) {
				if (typeof value === 'string') params.set(key, value);
				else content = Buffer.from(await value.arrayBuffer());
			}
		}
		if (params.get('signature') !== sign(params)) {
			return { status: 401, body: { error: { message: 'Invalid Signature' } } };
		}

		const id = `${params.get('type')}/${params.get('public_id')}`;
		if (action === 'upload') {
			this.files.set(id, content);
			return { status: 200, body: { public_id: params.get('public_id') } };
		}
		if (action === 'destroy') {
			const found = this.files.delete(id);
			return { status: 200, body: { result: found ? 'ok' : 'not found' } };
		}
		this.links.push(url.href.replace('http://storage', ''));
		const expired = Number(params.get('expires_at')) * 1000 < Date.now();
		const file = this.files.get(id);
		if (expired || !file) {
			return { status: 404, body: { error: { message: 'Not found' } } };
		}
		return { status: 200, body: file };
	}
}
