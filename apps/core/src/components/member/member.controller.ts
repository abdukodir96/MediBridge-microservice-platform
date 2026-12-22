import { BadRequestException, Controller, UseFilters } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { MemberService } from './member.service';
import { AccountService } from './account.service';
import { Member } from '../../libs/dto/member/member';
import {
	MemberInput,
	ResetPasswordInput,
	VerifyEmailInput,
} from '../../libs/dto/member/member.input';
import {
	LoginPayload,
	RequestPasswordResetPayload,
	UpdateMemberEmailPayload,
} from '../../libs/dto/member/member.rpc';
import { AuthService } from '../auth/auth.service';
import { RpcErrorFilter } from '../../libs/filters/rpc-error.filter';
import { isValidObjectId, ObjectId } from 'mongoose';

@UseFilters(RpcErrorFilter)
@Controller()
export class MemberController {
	constructor(
		private readonly memberService: MemberService,
		private readonly authService: AuthService,
		private readonly accountService: AccountService,
	) {}

	// TCP: signup message from the Gateway
	@MessagePattern({ cmd: 'member.signup' })
	public async signup(@Payload() input: MemberInput): Promise<Member> {
		console.log('TCP: member.signup');
		return await this.memberService.signup(input);
	}

	// TCP: login message from the Gateway
	@MessagePattern({ cmd: 'member.login' })
	public async login(@Payload() payload: LoginPayload): Promise<Member> {
		console.log('TCP: member.login');
		return await this.memberService.login(payload.input, payload.ipAddress);
	}

	@MessagePattern({ cmd: 'member.authenticate' })
	public async authenticate(@Payload() token: string): Promise<Member> {
		return await this.authService.verifyToken(token);
	}

	@MessagePattern({ cmd: 'member.getMyProfile' })
	public async getMyProfile(@Payload() memberId: string): Promise<Member> {
		return await this.memberService.getMember(this.toId(memberId));
	}

	@MessagePattern({ cmd: 'member.updateMyEmail' })
	public async updateMyEmail(
		@Payload() payload: UpdateMemberEmailPayload,
	): Promise<Member> {
		return await this.memberService.updateEmail(
			payload.memberId as unknown as ObjectId,
			payload.input,
		);
	}

	@MessagePattern({ cmd: 'member.requestPasswordReset' })
	public async requestPasswordReset(
		@Payload() payload: RequestPasswordResetPayload,
	): Promise<boolean> {
		return await this.accountService.requestPasswordReset(
			payload.input,
			payload.ipAddress,
		);
	}

	@MessagePattern({ cmd: 'member.resetPassword' })
	public async resetPassword(
		@Payload() input: ResetPasswordInput,
	): Promise<boolean> {
		return await this.accountService.resetPassword(input);
	}

	@MessagePattern({ cmd: 'member.verifyEmail' })
	public async verifyEmail(@Payload() input: VerifyEmailInput): Promise<boolean> {
		return await this.accountService.verifyEmail(input);
	}

	@MessagePattern({ cmd: 'member.resendVerificationEmail' })
	public async resendVerificationEmail(
		@Payload() memberId: string,
	): Promise<boolean> {
		return await this.accountService.resendVerification(this.toId(memberId));
	}

	private toId(memberId: unknown): ObjectId {
		if (typeof memberId !== 'string' || !isValidObjectId(memberId)) {
			throw new BadRequestException('Invalid member id');
		}
		return memberId as unknown as ObjectId;
	}
}
