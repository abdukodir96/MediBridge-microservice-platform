// Imported first by file.e2e-spec.ts: AppModule and the Cloudinary library
// read these while they are being loaded.
process.env.MONGO_URI =
	process.env.TEST_FILES_MONGO_URI ??
	'mongodb://localhost:27017/medibridge-file-test';
process.env.JWT_SECRET = 'test-secret';
process.env.SMTP_HOST = '';
process.env.CLOUDINARY_CLOUD_NAME = 'test-cloud';
process.env.CLOUDINARY_API_KEY = 'storage-key';
process.env.CLOUDINARY_API_SECRET = 'storage-secret';
// Makes the library use plain http; the port follows when the server is up
process.env.CLOUDINARY_URL =
	'cloudinary://storage-key:storage-secret@test-cloud?upload_prefix=http://127.0.0.1:1';
