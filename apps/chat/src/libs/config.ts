const PLACEHOLDER_SECRET = 'change-me-before-deploying'; // from .env.example

// Anyone who knows JWT_SECRET can sign a token for any member, so a missing,
// public or guessable value must stop the service instead of starting it.
export const getJwtSecret = (secret: string | undefined): string => {
  if (!secret) throw new Error('JWT_SECRET is not set');
  if (
    process.env.NODE_ENV === 'production' &&
    (secret === PLACEHOLDER_SECRET || secret.length < 32)
  ) {
    throw new Error(
      'JWT_SECRET is too weak for production: use at least 32 random characters',
    );
  }
  return secret;
};

// CORS_ORIGINS: comma-separated list of allowed site addresses. When empty,
// every origin is allowed in development and none in production.
export const isAllowedOrigin = (origin: string | undefined): boolean => {
  const allowed = (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  if (allowed.length) return !origin || allowed.includes(origin);
  return process.env.NODE_ENV !== 'production';
};
