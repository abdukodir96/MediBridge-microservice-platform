// Imported first by account.e2e-spec.ts: AppModule reads some of these while
// it is being loaded.
process.env.MONGO_URI =
	process.env.TEST_MONGO_URI ??
	'mongodb://localhost:27017/medibridge-account-test';
process.env.JWT_SECRET = 'test-secret';
process.env.SMTP_HOST = 'smtp.test';
process.env.SMTP_USER = '';
process.env.MAIL_FROM = 'MediBridge <no-reply@medibridge.test>';
process.env.SITE_URL = 'https://medibridge.test/';
