import { isMailConfigured, readMailSettings } from './config';

describe('readMailSettings', () => {
	const env = process.env;
	const set = (values: Record<string, string>) => {
		process.env = { ...values };
	};
	const MAIL = {
		SMTP_HOST: 'smtp.test',
		MAIL_FROM: 'no-reply@medibridge.test',
	};
	afterEach(() => {
		process.env = env;
	});

	it('is off, and names what is missing, when nothing is set', () => {
		set({});
		expect(readMailSettings()).toEqual({
			settings: null,
			missing: ['SMTP_HOST', 'MAIL_FROM'],
		});
		expect(isMailConfigured()).toBe(false);
	});

	it('uses the local web app and port 587 by default in development', () => {
		set(MAIL);
		expect(readMailSettings().settings).toMatchObject({
			port: 587,
			siteUrl: 'http://localhost:4000',
		});
	});

	// Links in real mails must never point at localhost or travel unencrypted
	it.each([
		'',
		'http://medibridge.test',
		'javascript:alert(1)',
		'medibridge.test',
	])('is off in production with the site address %p', (SITE_URL) => {
		set({ ...MAIL, NODE_ENV: 'production', SITE_URL });
		expect(readMailSettings()).toEqual({
			settings: null,
			missing: ['SITE_URL (an https:// address)'],
		});
	});

	it('drops the trailing slash of the site address', () => {
		set({
			...MAIL,
			NODE_ENV: 'production',
			SITE_URL: 'https://medibridge.test/',
		});
		expect(readMailSettings().settings?.siteUrl).toBe(
			'https://medibridge.test',
		);
	});

	it('asks for the password when a user name is set', () => {
		set({ ...MAIL, SMTP_USER: 'user' });
		expect(readMailSettings().missing).toEqual(['SMTP_PASSWORD']);
	});
});
