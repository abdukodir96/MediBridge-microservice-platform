import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { createHash, randomBytes } from 'crypto';
import { Model, ObjectId } from 'mongoose';
import { AccountTokenPurpose } from '../../libs/enums/account-token.enum';
import { MemberLang } from '../../libs/enums/member.enum';

export interface AccountToken {
	tokenHash: string;
	purpose: AccountTokenPurpose;
	memberId: ObjectId;
	email: string;
	lang: MemberLang;
	expiresAt: Date;
}

// A plain fast hash is enough here, unlike for passwords: the token is 256
// random bits, so it can't be found by guessing.
const hashToken = (token: string): string =>
	createHash('sha256').update(token).digest('hex');

@Injectable()
export class AccountTokenService {
	constructor(
		@InjectModel('AccountToken')
		private readonly tokenModel: Model<AccountToken>,
	) {}

	// Returns the token for the link; it exists nowhere else afterwards.
	// Earlier links stay valid until they expire: a second click on "send"
	// must not break the mail that is already on its way, and otherwise anyone
	// could keep cancelling a member's links by asking for new ones.
	public async issue(
		data: Omit<AccountToken, 'tokenHash' | 'expiresAt'>,
		lifetimeSeconds: number,
	): Promise<string> {
		const token = randomBytes(32).toString('base64url');
		await this.tokenModel.create({
			...data,
			tokenHash: hashToken(token),
			expiresAt: new Date(Date.now() + lifetimeSeconds * 1000),
		});
		return token;
	}

	// Finds and removes the link in one step, so of two simultaneous requests
	// with the same link only one gets it.
	public async consume(
		token: string,
		purpose: AccountTokenPurpose,
	): Promise<AccountToken | null> {
		return await this.tokenModel
			.findOneAndDelete({
				tokenHash: hashToken(token),
				purpose,
				expiresAt: { $gt: new Date() },
			})
			.exec();
	}

	public async revokeAll(memberId: ObjectId): Promise<void> {
		await this.tokenModel.deleteMany({ memberId }).exec();
	}
}
