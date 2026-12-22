import * as bcrypt from 'bcryptjs';

const SALT_ROUNDS = 10;

export const hashPassword = async (password: string): Promise<string> => {
	return await bcrypt.hash(password, SALT_ROUNDS);
};

export const comparePassword = async (
	password: string,
	hashed: string,
): Promise<boolean> => {
	return await bcrypt.compare(password, hashed);
};

const PLACEHOLDER_SECRET = 'change-me-before-deploying'; // from .env.example

// Anyone who knows JWT_SECRET can sign a token for any member (an ADMIN
// included), so a missing, public or guessable value must stop the service
// instead of starting it.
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
