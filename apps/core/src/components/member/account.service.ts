import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, ObjectId } from 'mongoose';
import { Member } from '../../libs/dto/member/member';
import {
	RequestPasswordResetInput,
	ResetPasswordInput,
	VerifyEmailInput,
} from '../../libs/dto/member/member.input';
import { AccountTokenPurpose } from '../../libs/enums/account-token.enum';
import { MemberLang, MemberStatus } from '../../libs/enums/member.enum';
import { accountError } from '../../libs/account-error';
import { hashPassword } from '../../libs/config';
import { AccountTokenService } from '../auth/account-token.service';
import { LoginProtectionService } from '../auth/login-protection.service';
import { RateLimitService } from '../auth/rate-limit.service';
import { MailService } from '../mail/mail.service';

const MINUTES = 60;
const HOURS = 60 * MINUTES;

const RESET_LINK_LIFETIME = 30 * MINUTES;
const VERIFICATION_LINK_LIFETIME = 24 * HOURS;

// At most this many mails to one address per window. The reset window is as
// long as a reset link lives, so someone who uses up another member's limit
// can't lock them out: that member then has working links in their mailbox.
const MAILS_PER_ADDRESS = 3;
const RESET_WINDOW = RESET_LINK_LIFETIME;
const VERIFICATION_WINDOW = 30 * MINUTES;
// For many addresses tried from one IP. Higher, because a hotel or a clinic
// shares one IP.
const RESETS_PER_IP = 10;

// Password reset and email confirmation
@Injectable()
export class AccountService {
	private readonly logger = new Logger(AccountService.name);

	constructor(
		@InjectModel('Member') private readonly memberModel: Model<Member>,
		private readonly tokens: AccountTokenService,
		private readonly rateLimit: RateLimitService,
		private readonly loginProtection: LoginProtectionService,
		private readonly mail: MailService,
	) {}

	// Answers the same, equally fast, whether or not the address has an
	// account: nothing before the return depends on it. The lookup and the mail
	// happen afterwards, in the background.
	public async requestPasswordReset(
		input: RequestPasswordResetInput,
		ipAddress: string,
	): Promise<boolean> {
		if (!this.mail.enabled) throw accountError('MAIL_UNAVAILABLE');
		const email = input.memberEmail.trim().toLowerCase();
		await this.rateLimit.hit(
			`reset:ip:${ipAddress}`,
			RESETS_PER_IP,
			RESET_WINDOW,
		);
		await this.rateLimit.hit(
			`reset:email:${email}`,
			MAILS_PER_ADDRESS,
			RESET_WINDOW,
		);

		this.inBackground('password reset', () =>
			this.sendResetLink(email, input.memberLang),
		);
		return true;
	}

	public async resetPassword(input: ResetPasswordInput): Promise<boolean> {
		const link = await this.tokens.consume(
			input.token,
			AccountTokenPurpose.PASSWORD_RESET,
		);
		if (!link) throw accountError('LINK_INVALID');

		// Matches on the address too: a link sent to an old address is worthless
		// once the member has changed it. Raising the version ends every login
		// made with the old password.
		const member = await this.memberModel
			.findOneAndUpdate(
				{
					_id: link.memberId,
					memberEmail: link.email,
					memberStatus: MemberStatus.ACTIVE,
				},
				{
					$set: {
						memberPassword: await hashPassword(input.memberPassword),
						memberEmailVerified: true, // they have just read a mail sent there
					},
					$inc: { memberTokenVersion: 1 },
				},
				{ new: true },
			)
			.exec();
		if (!member) throw accountError('LINK_INVALID');

		await this.tokens.revokeAll(member._id);
		await this.loginProtection.clearAll(link.email);
		this.inBackground('password notice', () =>
			this.mail.send(link.email, link.lang, 'passwordChanged', {
				path: '/login',
			}),
		);
		return true;
	}

	public async verifyEmail(input: VerifyEmailInput): Promise<boolean> {
		const link = await this.tokens.consume(
			input.token,
			AccountTokenPurpose.EMAIL_VERIFICATION,
		);
		if (!link) throw accountError('LINK_INVALID');

		const result = await this.memberModel
			.updateOne(
				{
					_id: link.memberId,
					memberEmail: link.email,
					memberStatus: MemberStatus.ACTIVE,
				},
				{ $set: { memberEmailVerified: true } },
			)
			.exec();
		if (!result.matchedCount) throw accountError('LINK_INVALID');
		return true;
	}

	// The "send again" button
	public async resendVerification(memberId: ObjectId): Promise<boolean> {
		if (!this.mail.enabled) throw accountError('MAIL_UNAVAILABLE');
		const member = await this.memberModel.findById(memberId).exec();
		if (!member || member.memberEmailVerified) return true;
		await this.limitVerification(member.memberEmail);
		this.inBackground('email confirmation', () =>
			this.sendVerificationLink(member),
		);
		return true;
	}

	// After signup and after an email change. Never fails the caller.
	public startVerification(member: Member): void {
		if (!this.mail.enabled) return;
		this.inBackground('email confirmation', async () => {
			await this.limitVerification(member.memberEmail);
			await this.sendVerificationLink(member);
		});
	}

	// Links sent to the old address stop working, and its owner hears about it
	public async emailChanged(member: Member, oldEmail: string): Promise<void> {
		await this.tokens.revokeAll(member._id);
		this.inBackground('email notice', () =>
			this.mail.send(oldEmail, member.memberLang, 'emailChanged'),
		);
		this.startVerification(member);
	}

	private async limitVerification(email: string): Promise<void> {
		await this.rateLimit.hit(
			`verify:email:${email}`,
			MAILS_PER_ADDRESS,
			VERIFICATION_WINDOW,
		);
	}

	private async sendResetLink(email: string, lang?: MemberLang): Promise<void> {
		const member = await this.memberModel
			.findOne({ memberEmail: email, memberStatus: MemberStatus.ACTIVE })
			.exec();
		if (!member) return;

		const mailLang = lang ?? member.memberLang;
		const token = await this.tokens.issue(
			{
				purpose: AccountTokenPurpose.PASSWORD_RESET,
				memberId: member._id,
				email,
				lang: mailLang,
			},
			RESET_LINK_LIFETIME,
		);
		await this.mail.send(email, mailLang, 'passwordReset', {
			path: '/reset-password',
			token,
		});
	}

	private async sendVerificationLink(member: Member): Promise<void> {
		const token = await this.tokens.issue(
			{
				purpose: AccountTokenPurpose.EMAIL_VERIFICATION,
				memberId: member._id,
				email: member.memberEmail,
				lang: member.memberLang,
			},
			VERIFICATION_LINK_LIFETIME,
		);
		await this.mail.send(member.memberEmail, member.memberLang, 'verifyEmail', {
			path: '/verify-email',
			token,
		});
	}

	// setImmediate: the answer is on its way before this work starts
	private inBackground(label: string, work: () => Promise<void>): void {
		setImmediate(() => {
			work().catch((err: Error) =>
				this.logger.error(`Background ${label} failed: ${err.message}`),
			);
		});
	}
}
