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

// CORS_ORIGINS: comma-separated list of allowed site addresses. When empty,
// every origin is allowed in development and none in production.
export const getCorsOrigin = (): string[] | boolean => {
	const allowed = (process.env.CORS_ORIGINS ?? '')
		.split(',')
		.map((item) => item.trim())
		.filter(Boolean);
	return allowed.length ? allowed : process.env.NODE_ENV !== 'production';
};

export interface MailSettings {
	host: string;
	port: number;
	user?: string;
	password?: string;
	from: string;
	siteUrl: string; // the web app's address, no trailing slash
}

const getSiteUrl = (): string | null => {
	const production = process.env.NODE_ENV === 'production';
	const value =
		process.env.SITE_URL?.trim() || (production ? '' : 'http://localhost:4000');
	if (!URL.canParse(value)) return null;
	const { protocol } = new URL(value);
	const allowed = production ? ['https:'] : ['https:', 'http:'];
	return allowed.includes(protocol) ? value.replace(/\/+$/, '') : null;
};

// Everything needed to send mail, or the names of the settings that are
// missing. Links in mail are built from SITE_URL and never from a request's
// Host or Origin header: whoever asks for a reset controls those, and could
// make the mail point at their own site.
export const readMailSettings = ():
	| { settings: MailSettings; missing: [] }
	| { settings: null; missing: string[] } => {
	const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, MAIL_FROM } =
		process.env;
	const siteUrl = getSiteUrl();
	const missing = [
		!SMTP_HOST && 'SMTP_HOST',
		!MAIL_FROM && 'MAIL_FROM',
		SMTP_USER && !SMTP_PASSWORD && 'SMTP_PASSWORD',
		!siteUrl &&
			(process.env.NODE_ENV === 'production'
				? 'SITE_URL (an https:// address)'
				: 'SITE_URL'),
	].filter((name): name is string => Boolean(name));

	if (missing.length || !SMTP_HOST || !MAIL_FROM || !siteUrl) {
		return { settings: null, missing };
	}
	return {
		settings: {
			host: SMTP_HOST,
			port: Number(SMTP_PORT) || 587,
			user: SMTP_USER || undefined,
			password: SMTP_PASSWORD || undefined,
			from: MAIL_FROM,
			siteUrl,
		},
		missing: [],
	};
};

export const isMailConfigured = (): boolean =>
	readMailSettings().settings !== null;
