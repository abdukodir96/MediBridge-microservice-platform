// Imported first by review.e2e-spec.ts: AppModule reads these while it is
// being loaded.
process.env.MONGO_URI =
	process.env.TEST_REVIEWS_MONGO_URI ??
	'mongodb://localhost:27017/medibridge-review-test';
process.env.JWT_SECRET = 'test-secret';
process.env.SMTP_HOST = '';
