import { BadRequestException, Controller, UseFilters } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { MemberService } from './member.service';
import { Member } from '../../libs/dto/member/member';
import { MemberInput } from '../../libs/dto/member/member.input';
import {
	LoginPayload,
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
		if (typeof memberId !== 'string' || !isValidObjectId(memberId)) {
			throw new BadRequestException('Invalid member id');
		}
		return await this.memberService.getMember(memberId as unknown as ObjectId);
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
}
