/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call --
   the answers of the API are untyped here */
// Who may upload, open and delete licenses and medical documents, against a
// real MongoDB on localhost:27017 or TEST_FILES_MONGO_URI (the database is
// dropped). Cloudinary is replaced by a local server, see fake-storage.ts.
import './file-test-env';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { ThrottlerStorage } from '@nestjs/throttler';
import { v2 as cloudinary } from 'cloudinary';
import { Connection, Types } from 'mongoose';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AuthService } from '../src/components/auth/auth.service';
import { FileCleanupService } from '../src/components/file/file-cleanup.service';
import { MAX_FILE_BYTES } from '../src/libs/file-limits';
import { FakeStorage } from './fake-storage';

const PDF = Buffer.from('%PDF-1.7\ninvented sample\n%%EOF');
const PNG = Buffer.from('89504e470d0a1a0a0000', 'hex');
const DAY = 24 * 60 * 60 * 1000;

interface Uploaded {
	status: number;
	id: string;
	code?: string;
	body: Record<string, any>;
}

describe('Licenses and medical documents', () => {
	const storage = new FakeStorage();
	let app: INestApplication;
	let db: Connection;
	let logged: jest.SpyInstance;
	let count = 0;

	let admin: string;
	let patient: string;
	let otherPatient: string;
	let owner: string;
	let otherOwner: string;
	let clinicId: string;
	let procedureId: string;

	const call = async (query: string, variables: object = {}, token = '') => {
		const req = request(app.getHttpServer()).post('/graphql');
		if (token) req.set('Authorization', `Bearer ${token}`);
		const { body } = await req.send({ query, variables });
		return {
			data: body.data,
			code: body.errors?.[0]?.extensions?.code as string | undefined,
			message: body.errors?.[0]?.message as string | undefined,
		};
	};

	const upload = async (
		token: string,
		filePurpose = 'MEDICAL_DOCUMENT',
		content: Buffer = PDF,
		fileName = 'Blood test.pdf',
	): Promise<Uploaded> => {
		const req = request(app.getHttpServer()).post('/files');
		if (token) req.set('Authorization', `Bearer ${token}`);
		const { status, body } = await req
			.field('filePurpose', filePurpose)
			.field('fileName', fileName)
			.attach('file', content, 'ignored.pdf');
		return { status, id: body._id, code: body.code, body };
	};

	const download = (token: string, fileId: string) => {
		const req = request(app.getHttpServer()).get(`/files/${fileId}`);
		if (token) req.set('Authorization', `Bearer ${token}`);
		return req.buffer(true).parse((res, done) => {
			const chunks: Buffer[] = [];
			res.on('data', (chunk: Buffer) => chunks.push(chunk));
			res.on('end', () => done(null, Buffer.concat(chunks)));
		});
	};
	const statusFor = async (token: string, fileId: string) =>
		(await download(token, fileId)).status;

	const book = (token: string, bookingDocumentIds?: string[]) =>
		call(
			`mutation ($input: BookingInput!) {
				createBooking(input: $input) { _id documents { _id fileName fileType fileSize } }
			}`,
			{
				input: {
					bookingClinicId: clinicId,
					bookingProcedureId: procedureId,
					bookingPreferredDate: '2099-01-01',
					bookingDocumentIds,
				},
			},
			token,
		);
	const remove = (token: string, fileId: string) =>
		call(
			`mutation ($id: String!) { deleteFile(fileId: $id) }`,
			{ id: fileId },
			token,
		);
	const createClinic = (token: string, clinicLicenseIds?: string[]) =>
		call(
			`mutation ($input: CreateClinicInput!) {
				createClinic(input: $input) { _id licenses { _id fileName } }
			}`,
			{
				input: {
					clinicName: 'Sample Clinic',
					clinicAddress: 'Seoul',
					clinicSpecialties: ['DENTAL'],
					clinicLicenseIds,
				},
			},
			token,
		);

	const signup = async (memberType: string): Promise<string> => {
		const { data } = await call(
			`mutation ($input: MemberInput!) { signup(input: $input) { accessToken } }`,
			{
				input: {
					memberEmail: `member${++count}@example.com`,
					memberPassword: 'password',
					memberNick: `nick${count}`,
					memberPhone: '1',
					memberType,
				},
			},
		);
		return data.signup.accessToken as string;
	};

	// A document that is part of a booking at the sample clinic
	const bookedDocument = async () => {
		const { id } = await upload(patient);
		const { data } = await book(patient, [id]);
		return { fileId: id, bookingId: data.createBooking._id as string };
	};
	const setBooking = (id: string, values: object) =>
		db
			.collection('bookings')
			.updateOne({ _id: new Types.ObjectId(id) }, { $set: values });
	const setClinic = (clinicStatus: string) =>
		db
			.collection('clinics')
			.updateOne(
				{ _id: new Types.ObjectId(clinicId) },
				{ $set: { clinicStatus } },
			);
	const age = (fileId: string, ms: number, values: object = {}) =>
		db
			.collection('privatefiles')
			.updateOne(
				{ _id: new Types.ObjectId(fileId) },
				{ $set: { updatedAt: new Date(Date.now() - ms), ...values } },
			);
	const cleanUp = () => app.get(FileCleanupService).run();

	beforeAll(async () => {
		logged = jest.spyOn(console, 'log').mockImplementation();
		cloudinary.config({ upload_prefix: await storage.start() });
		const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
			.overrideProvider(ThrottlerStorage)
			.useValue({
				increment: () =>
					Promise.resolve({ totalHits: 1, timeToExpire: 0, isBlocked: false }),
			})
			.compile();
		moduleRef.useLogger(false);
		app = moduleRef.createNestApplication();
		app.useGlobalPipes(
			new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }),
		);
		db = app.get<Connection>(getConnectionToken());
		await db.dropDatabase();
		await app.listen(0);
		await Promise.all(Object.values(db.models).map((m) => m.syncIndexes()));

		[patient, otherPatient, owner, otherOwner] = await Promise.all(
			['PATIENT', 'PATIENT', 'CLINIC', 'CLINIC'].map(signup),
		);
		const adminMember = await db.models.Member.create({
			memberEmail: 'admin@example.com',
			memberPassword: 'password',
			memberNick: 'admin',
			memberPhone: '1',
			memberType: 'ADMIN',
		});
		admin = await app.get(AuthService).createToken(adminMember as never);

		clinicId = (await createClinic(owner)).data.createClinic._id;
		await createClinic(otherOwner);
		await db
			.collection('clinics')
			.updateMany({}, { $set: { clinicStatus: 'VERIFIED' } });
		procedureId = String(
			(
				await db.models.Procedure.create({
					procedureName: 'Checkup',
					procedureCategory: 'DENTAL',
					procedurePriceMin: 1,
					procedurePriceMax: 2,
					procedureClinicId: clinicId,
				})
			)._id,
		);
	}, 30_000);

	afterAll(async () => {
		await db.dropDatabase();
		await app.close();
		await storage.stop();
	});

	beforeEach(async () => {
		storage.down = false;
		storage.files.clear();
		storage.links.length = 0;
		await db.collection('ratelimits').deleteMany({});
		await db.collection('privatefiles').deleteMany({});
		await setClinic('VERIFIED');
	});

	describe('uploading', () => {
		it('stores the content privately, under a random name', async () => {
			const { status, body } = await upload(
				patient,
				'MEDICAL_DOCUMENT',
				PNG,
				'진단서.png',
			);
			expect(status).toBe(201);
			expect(body).toEqual({
				_id: expect.any(String),
				fileName: '진단서.png',
				fileType: 'image/png',
				fileSize: PNG.length,
				createdAt: expect.any(String),
			});
			const [[key, content]] = [...storage.files];
			expect(key).toMatch(
				/^authenticated\/medibridge\/private\/[0-9a-f-]{36}$/,
			);
			expect(content.equals(PNG)).toBe(true);
		});

		it('refuses guests, invalid logins and the wrong kind of account', async () => {
			expect((await upload('')).status).toBe(401);
			expect((await upload('nonsense')).status).toBe(401);
			expect((await upload(owner)).status).toBe(403);
			expect((await upload(admin)).status).toBe(403);
			expect((await upload(patient, 'CLINIC_LICENSE')).status).toBe(403);
			expect((await upload(patient, 'OTHER')).status).toBe(400);
			expect(storage.files.size).toBe(0);
		});

		it('goes by the content, not by the name', async () => {
			for (const content of ['<html><script>1</script>', 'MZ\x90', ' %PDF-']) {
				const result = await upload(
					patient,
					'MEDICAL_DOCUMENT',
					Buffer.from(content),
				);
				expect([result.status, result.code]).toEqual([415, 'FILE_TYPE']);
			}
			const renamed = await upload(
				patient,
				'MEDICAL_DOCUMENT',
				PDF,
				'../result.pdf.hta',
			);
			expect(renamed.body.fileName).toBe('_result.pdf.hta.pdf');
		});

		it('accepts 10 MB and nothing larger', async () => {
			const file = Buffer.alloc(MAX_FILE_BYTES + 1);
			PDF.copy(file);
			const send = (content: Buffer) =>
				upload(patient, 'MEDICAL_DOCUMENT', content);
			expect((await send(file.subarray(0, MAX_FILE_BYTES))).status).toBe(201);
			expect((await send(file)).status).toBe(413);
			expect((await send(Buffer.alloc(0))).status).toBe(415);
			expect(storage.files.size).toBe(1);
		});

		it('refuses a request without a file or with two', async () => {
			const send = () =>
				request(app.getHttpServer())
					.post('/files')
					.set('Authorization', `Bearer ${patient}`)
					.field('filePurpose', 'MEDICAL_DOCUMENT')
					.field('fileName', 'a.pdf');
			expect((await send()).status).toBe(415);
			const two = send().attach('file', PDF, 'a').attach('file', PDF, 'b');
			expect((await two).status).toBe(400);
			expect(storage.files.size).toBe(0);
		});

		it('limits uploads per hour and files that were never submitted', async () => {
			const results: Uploaded[] = [];
			for (let i = 0; i < 16; i++) results.push(await upload(patient));
			expect(results.filter((r) => r.status === 201)).toHaveLength(15);
			expect(results[15].code).toBe('FILE_LIMIT');

			for (let i = 0; i < 14; i++) await upload(patient);
			const last = await upload(patient);
			expect([last.status, last.code]).toEqual([429, 'TOO_MANY_REQUESTS']);
			expect((await upload(otherPatient)).status).toBe(201);
		});

		it('leaves nothing usable behind when the storage fails', async () => {
			storage.down = true;
			const result = await upload(patient);
			expect([result.status, result.code]).toEqual([
				503,
				'STORAGE_UNAVAILABLE',
			]);
			storage.down = false;
			await cleanUp();
			expect(await db.collection('privatefiles').countDocuments()).toBe(0);
		});

		it('writes no file names, contents or storage links to the log', async () => {
			logged.mockClear();
			const { fileId } = await bookedDocument();
			await download(patient, fileId);
			await remove(patient, fileId);
			const text = JSON.stringify(logged.mock.calls);
			expect(text).toContain('createBooking');
			expect(text).not.toMatch(/Blood|sample|http|private\//);
		});
	});

	describe('medical documents', () => {
		it('belong to the booking and open for the patient and that clinic only', async () => {
			const { fileId } = await bookedDocument();
			for (const token of [patient, owner]) {
				const { status, body } = await download(token, fileId);
				expect(status).toBe(200);
				expect((body as Buffer).equals(PDF)).toBe(true);
			}
			expect(await statusFor('', fileId)).toBe(401);
			for (const token of [otherPatient, otherOwner, admin]) {
				expect(await statusFor(token, fileId)).toBe(404);
			}
		});

		it('are always saved, never shown or cached', async () => {
			const { fileId } = await bookedDocument();
			const { headers } = await download(owner, fileId);
			expect(headers['content-type']).toBe('application/octet-stream');
			expect(headers['content-disposition']).toBe(
				"attachment; filename*=UTF-8''Blood%20test.pdf",
			);
			expect(headers['x-content-type-options']).toBe('nosniff');
			expect(headers['cache-control']).toBe('private, no-store');
			expect(headers['content-security-policy']).toContain('sandbox');
			expect(headers.location).toBeUndefined();
		});

		it('need a login that is still valid', async () => {
			const { fileId } = await bookedDocument();
			const jwt = app.get(JwtService, { strict: false });
			const { _id } = jwt.decode<{ _id: string }>(patient);
			const expired = await jwt.signAsync({ _id }, { expiresIn: -1 });
			expect(await statusFor(expired, fileId)).toBe(401);
			// Not in the address either, where it would end up in logs
			const { status } = await request(app.getHttpServer()).get(
				`/files/${fileId}?token=${patient}`,
			);
			expect(status).toBe(401);
		});

		it('are fetched with a link that is valid for a minute at most', async () => {
			const { fileId } = await bookedDocument();
			await download(patient, fileId);
			const link = new URL(storage.links[0], 'http://storage');
			const seconds =
				Number(link.searchParams.get('expires_at')) - Date.now() / 1000;
			expect(seconds).toBeGreaterThan(0);
			expect(seconds).toBeLessThanOrEqual(61);
			expect(link.searchParams.get('type')).toBe('authenticated');
		});

		it('are seen by the uploader only before the booking is sent', async () => {
			const { id } = await upload(patient);
			expect(await statusFor(patient, id)).toBe(200);
			for (const token of [otherPatient, owner, admin]) {
				expect(await statusFor(token, id)).toBe(404);
			}
		});

		it('are closed to the clinic once cancelled or suspended', async () => {
			const { fileId, bookingId } = await bookedDocument();
			const listed = async () => {
				const { data } = await call(
					`{ getClinicBookings(input: { limit: 50 }) { list { _id documents { _id } } } }`,
					{},
					owner,
				);
				return data.getClinicBookings.list.find(
					(b: { _id: string }) => b._id === bookingId,
				).documents.length as number;
			};
			expect(await listed()).toBe(1);

			await setClinic('SUSPENDED');
			expect(await statusFor(owner, fileId)).toBe(404);
			expect(await listed()).toBe(0);

			await setClinic('VERIFIED');
			expect(await statusFor(owner, fileId)).toBe(200);
			await setBooking(bookingId, { bookingStatus: 'CANCELLED' });
			expect(await statusFor(owner, fileId)).toBe(404);
			expect(await listed()).toBe(0);
			expect(await statusFor(patient, fileId)).toBe(200);
		});

		it('of someone else, used twice or deleted can not be booked with', async () => {
			const bookings = () => db.collection('bookings').countDocuments();
			const mine = (await upload(patient)).id;
			const foreign = (await upload(otherPatient)).id;
			const license = (await upload(owner, 'CLINIC_LICENSE')).id;
			const { fileId: used } = await bookedDocument();
			const deleted = (await upload(patient)).id;
			await remove(patient, deleted);

			const before = await bookings();
			for (const id of [foreign, license, used, deleted, 'f'.repeat(24)]) {
				expect((await book(patient, [mine, id])).code).toBe('FILE_UNAVAILABLE');
			}
			expect(await bookings()).toBe(before);
			// The good one was let go each time and still works
			const { data } = await book(patient, [mine]);
			expect(data.createBooking.documents).toEqual([
				{
					_id: mine,
					fileName: 'Blood test.pdf',
					fileType: 'application/pdf',
					fileSize: PDF.length,
				},
			]);
		});

		it('go to only one of two simultaneous bookings', async () => {
			const { id } = await upload(patient);
			const results = await Promise.all([
				book(patient, [id]),
				book(patient, [id]),
			]);
			expect(results.filter((r) => r.data)).toHaveLength(1);
			expect(results.filter((r) => r.code === 'FILE_UNAVAILABLE')).toHaveLength(
				1,
			);
		});

		it('are at most five per booking, and ids must be ids', async () => {
			const ids = Array.from({ length: 6 }, () => String(new Types.ObjectId()));
			expect((await book(patient, ids)).code).toBe('BAD_REQUEST');
			expect((await book(patient, ['nope'])).code).toBe('BAD_REQUEST');
			expect((await book(patient, [ids[0], ids[0]])).code).toBe('BAD_REQUEST');
		});

		it('are optional', async () => {
			expect((await book(patient)).data.createBooking.documents).toEqual([]);
		});
	});

	describe('licenses', () => {
		const licenses = (token: string) =>
			call(
				`{ getClinicsForAdmin(input: { limit: 50 }) { list { _id licenses { _id fileName } } } }`,
				{},
				token,
			);

		it('come with a new clinic and open for its owner and admins only', async () => {
			const newOwner = await signup('CLINIC');
			const { id } = await upload(newOwner, 'CLINIC_LICENSE', PDF, 'License');
			expect(await statusFor(admin, id)).toBe(404); // not submitted yet
			const { data } = await createClinic(newOwner, [id]);
			expect(data.createClinic.licenses).toEqual([
				{ _id: id, fileName: 'License.pdf' },
			]);

			for (const token of [newOwner, admin]) {
				expect(await statusFor(token, id)).toBe(200);
			}
			for (const token of [owner, patient]) {
				expect(await statusFor(token, id)).toBe(404);
			}
			expect(await statusFor('', id)).toBe(401);
			const { list } = (await licenses(admin)).data.getClinicsForAdmin;
			expect(
				list.find((c: { _id: string }) => c._id === data.createClinic._id)
					.licenses,
			).toHaveLength(1);
		});

		it('of an existing clinic are added right away, five at most', async () => {
			for (let i = 0; i < 5; i++) {
				expect((await upload(owner, 'CLINIC_LICENSE')).status).toBe(201);
			}
			expect((await upload(owner, 'CLINIC_LICENSE')).code).toBe('FILE_LIMIT');
			const { data } = await call(
				'{ getMyClinic { licenses { _id } } }',
				{},
				owner,
			);
			expect(data.getMyClinic.licenses).toHaveLength(5);
		});

		it('are not part of the public clinic data', async () => {
			await upload(owner, 'CLINIC_LICENSE');
			const query = `query ($id: String!) { getClinic(clinicId: $id) { licenses { _id } } }`;
			for (const token of ['', patient, otherOwner]) {
				const result = await call(query, { id: clinicId }, token);
				expect([result.data, result.code]).toEqual([null, 'FORBIDDEN']);
			}
		});

		it('of a clinic that could not be created stay with the owner', async () => {
			const newOwner = await signup('CLINIC');
			const { id } = await upload(newOwner, 'CLINIC_LICENSE');
			const other = (await upload(otherPatient)).id;
			expect((await createClinic(newOwner, [id, other])).code).toBe(
				'FILE_UNAVAILABLE',
			);
			expect((await createClinic(newOwner, [id])).data).not.toBeNull();
		});
	});

	describe('deleting', () => {
		it('erases the content, for the uploader only', async () => {
			const { fileId } = await bookedDocument();
			for (const token of [otherPatient, owner, admin]) {
				expect((await remove(token, fileId)).code).toBe('FILE_NOT_FOUND');
			}
			expect((await remove('', fileId)).code).toBe('UNAUTHENTICATED');
			expect((await remove(patient, fileId)).data.deleteFile).toBe(true);
			expect(storage.files.size).toBe(0);
			for (const token of [patient, owner]) {
				expect(await statusFor(token, fileId)).toBe(404);
			}
			expect((await remove(patient, fileId)).code).toBe('FILE_NOT_FOUND');
		});

		it('closes the file at once and erases it later if the storage is down', async () => {
			const { fileId } = await bookedDocument();
			storage.down = true;
			expect((await remove(patient, fileId)).data.deleteFile).toBe(true);
			expect(await statusFor(owner, fileId)).toBe(404);
			await cleanUp();
			storage.down = false;
			expect(storage.files.size).toBe(1);
			await cleanUp();
			expect(storage.files.size).toBe(0);
			expect(await db.collection('privatefiles').countDocuments()).toBe(0);
		});
	});

	describe('cleanup', () => {
		const left = async () =>
			(await db.collection('privatefiles').find().toArray()).map((f) =>
				String(f._id),
			);

		it('removes what was never submitted after a day', async () => {
			const fresh = (await upload(patient)).id;
			const old = (await upload(patient)).id;
			const broken = (await upload(patient)).id;
			await age(fresh, 0.9 * DAY);
			await age(old, 1.1 * DAY);
			await age(broken, 0.1 * DAY, { fileStatus: 'UPLOADING' });
			await cleanUp();
			expect(await left()).toEqual([fresh]);
			expect(storage.files.size).toBe(1);
		});

		it('keeps the documents of open bookings and all licenses', async () => {
			const { fileId, bookingId } = await bookedDocument();
			const license = (await upload(owner, 'CLINIC_LICENSE')).id;
			await age(fileId, 400 * DAY);
			await age(license, 400 * DAY);
			// Long ago, but the visit is still to come / was changed recently
			await setBooking(bookingId, { updatedAt: new Date(0) });
			await cleanUp();
			await setBooking(bookingId, {
				bookingPreferredDate: new Date(0),
				updatedAt: new Date(),
			});
			await cleanUp();
			expect(await left()).toEqual([fileId, license]);
		});

		it('removes documents of cancelled bookings and 90 days after a visit', async () => {
			const cancelled = await bookedDocument();
			await setBooking(cancelled.bookingId, { bookingStatus: 'CANCELLED' });
			const past = await bookedDocument();
			const long = new Date(Date.now() - 91 * DAY);
			await setBooking(past.bookingId, {
				bookingStatus: 'COMPLETED',
				bookingPreferredDate: long,
				updatedAt: long,
			});
			const recent = await bookedDocument();
			await cleanUp();
			expect(await left()).toEqual([recent.fileId]);
			expect(storage.files.size).toBe(1);
		});

		it('removes files whose booking or clinic was never saved', async () => {
			const lost = { fileBookingId: new Types.ObjectId() };
			const first = (await upload(patient)).id;
			const second = (await upload(patient)).id;
			const license = (await upload(owner, 'CLINIC_LICENSE')).id;
			await age(first, 1.1 * DAY, lost);
			await age(second, 0.9 * DAY, lost);
			await age(license, 1.1 * DAY, { fileClinicId: new Types.ObjectId() });
			await cleanUp();
			expect(await left()).toEqual([second]);
		});
	});
});
