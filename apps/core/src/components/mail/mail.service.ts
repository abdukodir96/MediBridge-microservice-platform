import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import { type MailSettings, readMailSettings } from '../../libs/config';
import { MemberLang } from '../../libs/enums/member.enum';
import { type MailKind, renderMail } from './mail.templates';

const SECURE_PORT = 465; // TLS from the first byte; other ports use STARTTLS
const TIMEOUT_MS = 15_000;

// The path of a page in the web app, with its language prefix (English has
// none, see apps/web/src/i18n/routing.ts)
const localizedPath = (path: string, lang: MemberLang): string =>
	lang === MemberLang.EN ? path : `/${lang.toLowerCase()}${path}`;

@Injectable()
export class MailService implements OnModuleInit {
	private readonly logger = new Logger(MailService.name);
	private settings: MailSettings | null = null;
	private transporter: Transporter | null = null;

	public onModuleInit(): void {
		const { settings, missing } = readMailSettings();
		if (!settings) {
			this.logger.warn(
				`Mail is OFF, missing: ${missing.join(', ')}. Password reset and ` +
					'email confirmation do not work until these are set in .env.',
			);
			return;
		}
		this.settings = settings;
		this.transporter = createTransport({
			host: settings.host,
			port: settings.port,
			secure: settings.port === SECURE_PORT,
			// Never send the mail account's password over an unencrypted connection
			requireTLS: Boolean(settings.user),
			auth: settings.user
				? { user: settings.user, pass: settings.password }
				: undefined,
			connectionTimeout: TIMEOUT_MS,
			greetingTimeout: TIMEOUT_MS,
			socketTimeout: TIMEOUT_MS,
			disableFileAccess: true,
			disableUrlAccess: true,
		});
		// In the background: a mail server that is down must not stop Core, but a
		// wrong password should show up now and not at the first lost mail
		this.transporter.verify().then(
			() => this.logger.log(`Mail is on, sending through ${settings.host}`),
			(err: Error) =>
				this.logger.error(`Mail server check failed: ${err.message}`),
		);
	}

	public get enabled(): boolean {
		return this.transporter !== null;
	}

	// Sends one of the fixed mails. `link` puts the token behind a #, which
	// browsers send neither to the web server (its logs) nor to other sites
	// (the Referer header).
	public async send(
		to: string,
		lang: MemberLang,
		kind: MailKind,
		link?: { path: string; token?: string },
	): Promise<void> {
		if (!this.transporter || !this.settings) return;
		const url = link
			? this.settings.siteUrl +
				localizedPath(link.path, lang) +
				(link.token ? `#token=${link.token}` : '')
			: undefined;
		try {
			await this.transporter.sendMail({
				from: this.settings.from,
				// As an object, so the address is never parsed as a list of addresses
				to: { name: '', address: to },
				headers: { 'Auto-Submitted': 'auto-generated' },
				...renderMail(kind, lang, url),
			});
		} catch (err) {
			// Not the whole error: it can hold the recipient's address
			const { code, responseCode } = err as {
				code?: string;
				responseCode?: number;
			};
			this.logger.error(
				`Mail ${kind} was not sent: ${code ?? 'unknown error'} ${responseCode ?? ''}`,
			);
		}
	}
}
