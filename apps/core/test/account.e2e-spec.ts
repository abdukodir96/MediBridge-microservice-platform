/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call --
   the answers of the GraphQL API are untyped here */
// Password reset and email confirmation against a real MongoDB, because the
// rules under test (single use, limits, expiry) live in its atomic updates.
// Needs one on localhost:27017 or TEST_MONGO_URI; the database is dropped.
// Mail is never sent: nodemailer is replaced and the messages are collected.
import './account-test-env';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { ThrottlerStorage } from '@nestjs/throttler';
import { Connection } from 'mongoose';
import request from 'supertest';
import { AppModule } from '../src/app.module';

interface Mail {
	to: { address: string };
	subject: string;
	text: string;
	html: string;
}
const mails: Mail[] = [];

jest.mock('nodemailer', () => ({
	createTransport: () => ({
		verify: () => Promise.resolve(true),
		sendMail: (mail: Mail) => {
			mails.push(mail);
			return Promise.resolve();
		},
	}),
}));

const PASSWORD = 'first-password';
const NEW_PASSWORD = 'second-password';

const until = async (ready: () => boolean | Promise<boolean>) => {
	for (let i = 0; i < 100; i++) {
		if (await ready()) return;
		await new Promise((resolve) => setTimeout(resolve, 20));
	}
	throw new Error('Timed out');
};
// Long enough for background work that is expected NOT to send anything
const settle = () => new Promise((resolve) => setTimeout(resolve, 200));

describe('Password reset and email confirmation', () => {
	let app: INestApplication;
	let db: Connection;
	let logged: jest.SpyInstance;
	let count = 0;

	const call = async (
		query: string,
		variables: object = {},
		token?: string,
		headers: Record<string, string> = {},
	) => {
		const req = request(app.getHttpServer()).post('/graphql').set(headers);
		if (token) req.set('Authorization', `Bearer ${token}`);
		const { body } = await req.send({ query, variables });
		return {
			data: body.data,
			code: body.errors?.[0]?.extensions?.code as string | undefined,
			message: body.errors?.[0]?.message as string | undefined,
		};
	};

	const signup = async (memberType = 'PATIENT') => {
		const memberEmail = `member${++count}@example.com`;
		const { data } = await call(
			`mutation ($input: MemberInput!) {
				signup(input: $input) { _id accessToken memberEmailVerified emailConfirmationRequired }
			}`,
			{
				input: {
					memberEmail,
					memberPassword: PASSWORD,
					memberNick: 'Nick<b>',
					memberPhone: '1',
					memberType,
				},
			},
		);
		return { memberEmail, ...data.signup } as {
			_id: string;
			memberEmail: string;
			accessToken: string;
			memberEmailVerified: boolean;
			emailConfirmationRequired: boolean;
		};
	};
	const login = (memberEmail: string, memberPassword: string) =>
		call(
			`mutation ($input: LoginInput!) { login(input: $input) { accessToken memberEmailVerified } }`,
			{ input: { memberEmail, memberPassword } },
		);
	const profile = (token: string) =>
		call(
			`{ getMyProfile { memberEmail memberEmailVerified emailConfirmationRequired } }`,
			{},
			token,
		);
	const requestReset = (
		memberEmail: string,
		input: object = {},
		headers: Record<string, string> = {},
	) =>
		call(
			`mutation ($input: RequestPasswordResetInput!) { requestPasswordReset(input: $input) }`,
			{ input: { memberEmail, ...input } },
			undefined,
			headers,
		);
	const reset = (token: string, memberPassword = NEW_PASSWORD) =>
		call(
			`mutation ($input: ResetPasswordInput!) { resetPassword(input: $input) }`,
			{ input: { token, memberPassword } },
		);
	const verify = (token: string) =>
		call(
			`mutation ($input: VerifyEmailInput!) { verifyEmail(input: $input) }`,
			{ input: { token } },
		);
	const changeEmail = (
		token: string,
		memberEmail: string,
		memberPassword: string,
	) =>
		call(
			`mutation ($input: UpdateMemberEmailInput!) {
				updateMyEmail(input: $input) { memberEmail memberEmailVerified }
			}`,
			{ input: { memberEmail, memberPassword } },
			token,
		);
	const book = (token: string) =>
		call(
			`mutation ($input: BookingInput!) { createBooking(input: $input) { _id } }`,
			{
				input: {
					bookingClinicId: 'a'.repeat(24),
					bookingProcedureId: 'b'.repeat(24),
					bookingPreferredDate: '2099-01-01',
				},
			},
			token,
		);

	const mailsTo = (email: string, page: string) =>
		mails.filter((m) => m.to.address === email && m.text.includes(page));
	const linkTokens = async (email: string, page: string, expected = 1) => {
		await until(() => mailsTo(email, page).length >= expected);
		return mailsTo(email, page).map(
			(m) => /#token=([\w-]{43})/.exec(m.text)![1],
		);
	};
	const resetToken = async (email: string) => {
		await requestReset(email);
		return (await linkTokens(email, '/reset-password')).at(-1)!;
	};

	beforeAll(async () => {
		logged = jest.spyOn(console, 'log').mockImplementation();
		const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
			// The per-minute limit would stop the tests; the limits per address
			// and per IP are separate and stay on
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
		await app.listen(0); // one server for all, so parallel requests share it
		await Promise.all(Object.values(db.models).map((m) => m.syncIndexes()));
	}, 30_000);

	afterAll(async () => {
		await db.dropDatabase();
		await app.close();
	});

	beforeEach(async () => {
		await db.collection('ratelimits').deleteMany({});
	});

	describe('password reset', () => {
		it('sets the new password, ends every earlier login and tells the member', async () => {
			const { memberEmail, accessToken } = await signup();
			const second = (await login(memberEmail, PASSWORD)).data.login
				.accessToken;

			expect(
				(await reset(await resetToken(memberEmail))).data.resetPassword,
			).toBe(true);

			expect((await login(memberEmail, PASSWORD)).message).toBe(
				'Invalid credentials',
			);
			expect((await profile(accessToken)).code).toBe('UNAUTHENTICATED');
			expect((await profile(second)).code).toBe('UNAUTHENTICATED');
			const fresh = (await login(memberEmail, NEW_PASSWORD)).data.login;
			expect(
				(await profile(fresh.accessToken)).data.getMyProfile.memberEmail,
			).toBe(memberEmail);
			// Reading the mail also proved the address
			expect(fresh.memberEmailVerified).toBe(true);
			await until(() =>
				mails.some(
					(m) =>
						m.to.address === memberEmail && m.subject.includes('was changed'),
				),
			);
		});

		it('accepts a link once', async () => {
			const { memberEmail } = await signup();
			const token = await resetToken(memberEmail);
			expect((await reset(token)).data.resetPassword).toBe(true);
			expect((await reset(token, 'third-password')).code).toBe('LINK_INVALID');
			expect((await login(memberEmail, NEW_PASSWORD)).data).not.toBeNull();
		});

		it('gives one link to only one of many simultaneous requests', async () => {
			const { memberEmail } = await signup();
			const token = await resetToken(memberEmail);
			const passwords = Array.from(
				{ length: 10 },
				(_, i) => `password-number-${i}`,
			);
			const results = await Promise.all(passwords.map((p) => reset(token, p)));
			const winners = passwords.filter(
				(_, i) => results[i].data?.resetPassword,
			);
			expect(winners).toHaveLength(1);
			expect(results.filter((r) => r.code === 'LINK_INVALID')).toHaveLength(9);
			expect((await login(memberEmail, winners[0])).data).not.toBeNull();
		});

		it('refuses an expired link even before MongoDB removes it', async () => {
			const { memberEmail } = await signup();
			const token = await resetToken(memberEmail);
			const [link] = await db
				.collection('accounttokens')
				.find({ email: memberEmail, purpose: 'PASSWORD_RESET' })
				.toArray();
			const minutes = (link.expiresAt.getTime() - Date.now()) / 60_000;
			expect(minutes).toBeGreaterThan(29);
			expect(minutes).toBeLessThanOrEqual(30);

			await db
				.collection('accounttokens')
				.updateOne(
					{ _id: link._id },
					{ $set: { expiresAt: new Date(Date.now() - 1) } },
				);
			expect((await reset(token)).code).toBe('LINK_INVALID');
			expect((await login(memberEmail, PASSWORD)).data).not.toBeNull();
		});

		it('stops the other links of the member once one was used', async () => {
			const { memberEmail } = await signup();
			await requestReset(memberEmail);
			await requestReset(memberEmail);
			const [first, second] = await linkTokens(
				memberEmail,
				'/reset-password',
				2,
			);
			expect((await reset(first)).data.resetPassword).toBe(true);
			expect((await reset(second)).code).toBe('LINK_INVALID');
		});

		it('stores only a hash of the token and never logs it', async () => {
			const { memberEmail } = await signup();
			const token = await resetToken(memberEmail);
			const stored = await db.collection('accounttokens').find({}).toArray();
			expect(JSON.stringify(stored)).not.toContain(token);
			await reset(token);
			expect(JSON.stringify(logged.mock.calls)).not.toContain(token);
		});

		it('answers the same for an address without an account and mails nobody', async () => {
			const { memberEmail } = await signup();
			const known = await requestReset(memberEmail);
			const unknown = await requestReset('nobody@example.com');
			expect(unknown).toEqual(known);
			await settle();
			expect(
				mails.filter((m) => m.to.address === 'nobody@example.com'),
			).toHaveLength(0);
		});

		it.each(['BLOCKED', 'DELETED'])(
			'sends nothing to a %s account and refuses its old link',
			async (memberStatus) => {
				const { memberEmail } = await signup();
				const token = await resetToken(memberEmail);
				await db
					.collection('members')
					.updateOne({ memberEmail }, { $set: { memberStatus } });
				expect(
					(await requestReset(memberEmail)).data.requestPasswordReset,
				).toBe(true);
				await settle();
				expect(mailsTo(memberEmail, '/reset-password')).toHaveLength(1);
				expect((await reset(token)).code).toBe('LINK_INVALID');
			},
		);

		it('limits requests per address, known or not, whatever its spelling', async () => {
			const { memberEmail } = await signup();
			for (const email of [memberEmail, 'nobody2@example.com']) {
				await Promise.all([
					requestReset(email),
					requestReset(email),
					requestReset(email),
				]);
				expect((await requestReset(email)).code).toBe('TOO_MANY_REQUESTS');
				expect((await requestReset(email.toUpperCase())).code).toBe(
					'TOO_MANY_REQUESTS',
				);
			}
			await settle();
			expect(mailsTo(memberEmail, '/reset-password')).toHaveLength(3);
		});

		it('limits simultaneous requests too', async () => {
			const results = await Promise.all(
				Array.from({ length: 8 }, () => requestReset('burst@example.com')),
			);
			expect(results.filter((r) => r.data?.requestPasswordReset)).toHaveLength(
				3,
			);
		});

		it('limits requests per IP over many addresses', async () => {
			for (let i = 0; i < 10; i++) {
				expect((await requestReset(`ip${i}@example.com`)).code).toBeUndefined();
			}
			expect((await requestReset('ip10@example.com')).code).toBe(
				'TOO_MANY_REQUESTS',
			);
			// A made-up X-Forwarded-For is not another IP
			expect(
				(
					await requestReset(
						'ip11@example.com',
						{},
						{ 'X-Forwarded-For': '9.9.9.9' },
					)
				).code,
			).toBe('TOO_MANY_REQUESTS');
		});

		it('starts a new window once the old one is over', async () => {
			await Promise.all(
				[1, 2, 3].map(() => requestReset('window@example.com')),
			);
			expect((await requestReset('window@example.com')).code).toBe(
				'TOO_MANY_REQUESTS',
			);
			await db
				.collection('ratelimits')
				.updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1) } });
			expect(
				(await requestReset('window@example.com')).data.requestPasswordReset,
			).toBe(true);
		});

		it('builds the link from SITE_URL, never from request headers', async () => {
			const { memberEmail } = await signup();
			await requestReset(
				memberEmail,
				{},
				{
					Host: 'evil.test',
					Origin: 'https://evil.test',
					'X-Forwarded-Host': 'evil.test',
				},
			);
			await linkTokens(memberEmail, '/reset-password');
			const [mail] = mailsTo(memberEmail, '/reset-password');
			expect(mail.text).toContain(
				'https://medibridge.test/reset-password#token=',
			);
			expect(mail.text + mail.html).not.toContain('evil.test');
		});

		it.each([
			['EN', ''],
			['KO', '/ko'],
			['ZH', '/zh'],
			['JA', '/ja'],
		])(
			'writes the mail in %s and links to that language',
			async (memberLang, prefix) => {
				const { memberEmail } = await signup();
				await requestReset(memberEmail, { memberLang });
				await linkTokens(memberEmail, '/reset-password');
				expect(mailsTo(memberEmail, '/reset-password')[0].text).toContain(
					`https://medibridge.test${prefix}/reset-password#token=`,
				);
			},
		);

		it('unlocks a login that was locked by wrong guesses', async () => {
			const { memberEmail } = await signup();
			for (let i = 0; i < 3; i++) await login(memberEmail, 'wrong-password');
			expect((await login(memberEmail, PASSWORD)).data).toBeNull();
			await reset(await resetToken(memberEmail));
			expect((await login(memberEmail, NEW_PASSWORD)).data).not.toBeNull();
		});

		it('keeps logins from before this feature working until a reset', async () => {
			const { memberEmail, accessToken } = await signup();
			await db
				.collection('members')
				.updateOne({ memberEmail }, { $unset: { memberTokenVersion: 1 } });
			expect((await profile(accessToken)).data.getMyProfile.memberEmail).toBe(
				memberEmail,
			);
			await reset(await resetToken(memberEmail));
			expect((await profile(accessToken)).code).toBe('UNAUTHENTICATED');
		});

		it('refuses a password outside the signup rules and keeps the link usable', async () => {
			const { memberEmail } = await signup();
			const token = await resetToken(memberEmail);
			expect((await reset(token, 'short')).code).toBe('BAD_REQUEST');
			expect((await reset(token)).data.resetPassword).toBe(true);
		});
	});

	describe('email confirmation', () => {
		it('lets a new member book only after confirming', async () => {
			const member = await signup();
			expect(member).toMatchObject({
				memberEmailVerified: false,
				emailConfirmationRequired: true,
			});
			expect((await book(member.accessToken)).code).toBe('EMAIL_NOT_VERIFIED');

			const [token] = await linkTokens(member.memberEmail, '/verify-email');
			expect((await verify(token)).data.verifyEmail).toBe(true);
			expect((await verify(token)).code).toBe('LINK_INVALID');

			expect(
				(await profile(member.accessToken)).data.getMyProfile,
			).toMatchObject({
				memberEmailVerified: true,
				emailConfirmationRequired: false,
			});
			// Past the guard: now it is about the clinic, which does not exist
			expect((await book(member.accessToken)).message).toBe(
				'Clinic not found or not verified',
			);
		});

		it('lets a new owner list a clinic only after confirming', async () => {
			const { accessToken } = await signup('CLINIC');
			const { code } = await call(
				`mutation { createClinic(input: { clinicName: "Test", clinicAddress: "Seoul", clinicSpecialties: [DENTAL] }) { _id } }`,
				{},
				accessToken,
			);
			expect(code).toBe('EMAIL_NOT_VERIFIED');
		});

		it('does not restrict accounts from before this feature', async () => {
			const { memberEmail, accessToken } = await signup();
			await db
				.collection('members')
				.updateOne({ memberEmail }, { $unset: { memberEmailVerified: 1 } });
			expect((await profile(accessToken)).data.getMyProfile).toMatchObject({
				memberEmailVerified: null,
				emailConfirmationRequired: false,
			});
			expect((await book(accessToken)).message).toBe(
				'Clinic not found or not verified',
			);
		});

		it('does not restrict anyone while mail is not configured', async () => {
			const { accessToken } = await signup();
			process.env.SMTP_HOST = '';
			try {
				expect(
					(await profile(accessToken)).data.getMyProfile
						.emailConfirmationRequired,
				).toBe(false);
				expect((await book(accessToken)).message).toBe(
					'Clinic not found or not verified',
				);
			} finally {
				process.env.SMTP_HOST = 'smtp.test';
			}
		});

		it('does not accept a link of the other kind', async () => {
			const { memberEmail } = await signup();
			const [verifyToken] = await linkTokens(memberEmail, '/verify-email');
			const resetLink = await resetToken(memberEmail);
			expect((await reset(verifyToken)).code).toBe('LINK_INVALID');
			expect((await verify(resetLink)).code).toBe('LINK_INVALID');
			expect((await verify(verifyToken)).data.verifyEmail).toBe(true);
		});

		it('refuses values that are not a token', async () => {
			for (const token of ['', 'x', 'a'.repeat(44), '{"$ne":null}']) {
				expect((await verify(token)).code).toBe('BAD_REQUEST');
			}
		});

		it('sends again only to the logged-in member, with a limit', async () => {
			const resend = (token?: string) =>
				call('mutation { resendVerificationEmail }', {}, token);
			expect((await resend()).code).toBe('UNAUTHENTICATED');

			const { memberEmail, accessToken } = await signup();
			await linkTokens(memberEmail, '/verify-email');
			await resend(accessToken);
			await resend(accessToken);
			expect((await resend(accessToken)).code).toBe('TOO_MANY_REQUESTS');
			expect(await linkTokens(memberEmail, '/verify-email', 3)).toHaveLength(3);
		});

		it('never puts what a member typed into a mail', async () => {
			await signup();
			await settle();
			expect(mails.length).toBeGreaterThan(0);
			expect(JSON.stringify(mails)).not.toContain('Nick');
		});
	});

	describe('email change', () => {
		it('needs the current password', async () => {
			const { memberEmail, accessToken } = await signup();
			expect(
				(await changeEmail(accessToken, 'thief@example.com', 'wrong-password'))
					.code,
			).toBe('WRONG_PASSWORD');
			expect((await profile(accessToken)).data.getMyProfile.memberEmail).toBe(
				memberEmail,
			);
			// Guessing here is locked like guessing at login, the login itself is not
			await changeEmail(accessToken, 'thief@example.com', 'wrong-password');
			await changeEmail(accessToken, 'thief@example.com', 'wrong-password');
			expect(
				(await changeEmail(accessToken, 'thief@example.com', PASSWORD)).message,
			).toContain('Too many attempts');
			expect((await login(memberEmail, PASSWORD)).data).not.toBeNull();
		});

		it('ends links to the old address, tells it, and asks to confirm the new one', async () => {
			const { memberEmail, accessToken } = await signup();
			const [oldVerify] = await linkTokens(memberEmail, '/verify-email');
			const oldReset = await resetToken(memberEmail);
			const next = `changed-${memberEmail}`;

			expect(
				(await changeEmail(accessToken, next, PASSWORD)).data.updateMyEmail,
			).toEqual({ memberEmail: next, memberEmailVerified: false });
			expect((await reset(oldReset)).code).toBe('LINK_INVALID');
			expect((await verify(oldVerify)).code).toBe('LINK_INVALID');
			await until(() =>
				mails.some(
					(m) =>
						m.to.address === memberEmail &&
						m.subject.includes('email address was changed'),
				),
			);
			const [token] = await linkTokens(next, '/verify-email');
			expect((await verify(token)).data.verifyEmail).toBe(true);
		});

		// The link was used in the same moment the address changed
		it('refuses a link whose address is no longer the member’s', async () => {
			const { memberEmail } = await signup();
			const token = await resetToken(memberEmail);
			await db
				.collection('members')
				.updateOne(
					{ memberEmail },
					{ $set: { memberEmail: `moved-${memberEmail}` } },
				);
			expect((await reset(token)).code).toBe('LINK_INVALID');
			expect(
				(await login(`moved-${memberEmail}`, PASSWORD)).data,
			).not.toBeNull();
		});
	});
});
