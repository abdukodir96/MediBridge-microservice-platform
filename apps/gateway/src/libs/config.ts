// CORS_ORIGINS: comma-separated list of allowed site addresses. When empty,
// every origin is allowed in development and none in production.
export const getCorsOrigin = (): string[] | boolean => {
	const allowed = (process.env.CORS_ORIGINS ?? '')
		.split(',')
		.map((item) => item.trim())
		.filter(Boolean);
	return allowed.length ? allowed : process.env.NODE_ENV !== 'production';
};
