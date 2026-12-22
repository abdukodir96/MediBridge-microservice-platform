/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-return --
   the answers of the API are untyped here */
// Who may write, read and delete reviews, against a real MongoDB on
// localhost:27017 or TEST_REVIEWS_MONGO_URI (the database is dropped).
import './review-test-env';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { ThrottlerStorage } from '@nestjs/throttler';
import { Connection, Types } from 'mongoose';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AuthService } from '../src/components/auth/auth.service';

describe('Reviews', () => {
	let app: INestApplication;
	let db: Connection;
	let count = 0;

	let admin: string;
	let patient: string;
	let patientId: Types.ObjectId;
	let otherPatient: string;
	let otherPatientId: Types.ObjectId;
	let owner: string;
	let clinicId: Types.ObjectId;

	const call = async (query: string, variables: object = {}, token = '') => {
		const req = request(app.getHttpServer()).post('/graphql');
		if (token) req.set('Authorization', `Bearer ${token}`);
		const { body } = await req.send({ query, variables });
		return {
			data: body.data,
			message: body.errors?.[0]?.message as string | undefined,
		};
	};

	const member = async (memberType: string) => {
		const created = await db.models.Member.create({
			memberEmail: `member${++count}@example.com`,
			memberPassword: 'password',
			memberNick: `nick${count}`,
			memberPhone: '+821000000000',
			memberType,
		});
		const token = await app.get(AuthService).createToken(created as never);
		return { id: created._id as Types.ObjectId, token };
	};

	const booking = async (
		bookingPatientId: Types.ObjectId,
		bookingStatus = 'COMPLETED',
	) =>
		String(
			(
				await db.models.Booking.create({
					bookingPatientId,
					bookingStatus,
					bookingClinicId: clinicId,
					bookingProcedureId: new Types.ObjectId(),
					bookingPreferredDate: new Date(),
				})
			)._id,
		);

	const write = (token: string, reviewBookingId: string, values: object = {}) =>
		call(
			`mutation ($input: ReviewInput!) { createReview(input: $input) { _id } }`,
			{ input: { reviewBookingId, reviewRating: 5, ...values } },
			token,
		);
	const remove = (token: string, reviewId: string) =>
		call(
			`mutation ($id: String!) { deleteReview(reviewId: $id) }`,
			{ id: reviewId },
			token,
		);
	const list = async () =>
		(
			await call(
				`query ($id: String!) {
					getReviewsByClinic(clinicId: $id, input: {}) {
						total
						list { _id reviewPatientId reviewRating patient { memberNick } }
					}
				}`,
				{ id: String(clinicId) },
			)
		).data.getReviewsByClinic;
	const rating = async () => {
		const clinic = await db.models.Clinic.findById(clinicId);
		return [clinic?.get('clinicRating'), clinic?.get('clinicReviewCount')];
	};

	beforeAll(async () => {
		jest.spyOn(console, 'log').mockImplementation();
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

		admin = (await member('ADMIN')).token;
		({ id: patientId, token: patient } = await member('PATIENT'));
		({ id: otherPatientId, token: otherPatient } = await member('PATIENT'));
		const clinicOwner = await member('CLINIC');
		owner = clinicOwner.token;
		clinicId = (
			await db.models.Clinic.create({
				clinicName: 'Sample Clinic',
				clinicAddress: 'Seoul',
				clinicSpecialties: ['DENTAL'],
				clinicStatus: 'VERIFIED',
				clinicOwnerId: clinicOwner.id,
			})
		)._id as Types.ObjectId;
	}, 30_000);

	afterAll(async () => {
		await db.dropDatabase();
		await app.close();
	});

	beforeEach(async () => {
		await db.collection('reviews').deleteMany({});
		await db.collection('bookings').deleteMany({});
	});

	it('needs a completed booking of the same patient', async () => {
		const own = await booking(patientId);
		expect((await write('', own)).message).toBe('No token provided');
		expect((await write(owner, own)).message).toMatch('Access denied');
		expect((await write(otherPatient, own)).message).toBe(
			'This is not your booking',
		);
		const paid = await booking(patientId, 'PAID');
		expect((await write(patient, paid)).message).toMatch('Cannot review');
		expect(
			(await write(patient, own, { reviewText: 'x'.repeat(1001) })).message,
		).toMatch('reviewText');
		expect((await list()).total).toBe(0);

		expect((await write(patient, own)).message).toBeUndefined();
		expect((await write(patient, own)).message).toBe(
			'This booking has already been reviewed',
		);
		expect((await list()).total).toBe(1);
	});

	it('shows reviews to guests without contact details', async () => {
		await write(patient, await booking(patientId));
		expect((await list()).list[0]).toMatchObject({
			reviewPatientId: String(patientId),
			patient: { memberNick: expect.any(String) },
		});
		for (const field of ['memberEmail', 'memberPhone', 'memberFullName']) {
			const { message } = await call(
				`{ getReviewsByClinic(clinicId: "${String(clinicId)}", input: {}) {
					list { patient { ${field} } }
				} }`,
			);
			expect(message).toMatch(`Cannot query field "${field}"`);
		}
	});

	it('lets only the author or an admin delete a review', async () => {
		const first = await booking(patientId);
		const reviewId = (await write(patient, first, { reviewRating: 1 })).data
			.createReview._id as string;
		const other = (await write(otherPatient, await booking(otherPatientId)))
			.data.createReview._id as string;
		expect(await rating()).toEqual([3, 2]);

		expect((await remove('', reviewId)).message).toBe('No token provided');
		expect((await remove(owner, reviewId)).message).toMatch('Access denied');
		expect((await remove(otherPatient, reviewId)).message).toBe(
			'Review not found',
		);
		expect((await remove(patient, 'nonsense')).message).toBe(
			'Invalid review id',
		);
		expect((await list()).total).toBe(2);

		expect((await remove(patient, reviewId)).data.deleteReview).toBe(true);
		expect(await rating()).toEqual([5, 1]);
		expect((await remove(patient, reviewId)).message).toBe('Review not found');

		expect((await remove(admin, other)).data.deleteReview).toBe(true);
		expect(await rating()).toEqual([0, 0]);

		// The booking is free for a new review
		expect((await write(patient, first)).message).toBeUndefined();
		expect(await rating()).toEqual([5, 1]);
	});
});
