import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Member } from '../../libs/dto/member/member';
import { MemberStatus } from '../../libs/enums/member.enum';

type VersionedMember = Member & { memberTokenVersion?: number };

@Injectable()
export class AuthService {
	constructor(
		private jwtService: JwtService,
		@InjectModel('Member') private readonly memberModel: Model<VersionedMember>,
	) {}

	async createToken(member: VersionedMember): Promise<string> {
		const payload = {
			_id: member._id,
			memberType: member.memberType,
			memberNick: member.memberNick,
			tokenVersion: member.memberTokenVersion ?? 0,
		};
		return await this.jwtService.signAsync(payload);
	}

	async verifyToken(token: string): Promise<Member> {
		const decoded = await this.jwtService.verifyAsync(token);

		// A 30-day token shouldn't outlive an account being blocked/deleted or
		// losing its role, so status AND memberType come from the DB every time.
		const member = await this.memberModel
			.findById(decoded._id, {
				memberStatus: 1,
				memberType: 1,
				memberNick: 1,
				memberEmailVerified: 1,
				memberTokenVersion: 1,
			})
			.exec();
		if (!member || member.memberStatus !== MemberStatus.ACTIVE) {
			throw new UnauthorizedException('Account is no longer active');
		}
		// Issued before the password was reset. Tokens from before this check
		// existed carry no version and count as 0, the value members start with.
		if ((decoded.tokenVersion ?? 0) !== (member.memberTokenVersion ?? 0)) {
			throw new UnauthorizedException('This login has ended');
		}

		return {
			...decoded,
			memberType: member.memberType,
			memberNick: member.memberNick,
			memberEmailVerified: member.memberEmailVerified,
		};
	}
}
