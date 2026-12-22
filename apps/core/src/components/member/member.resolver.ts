import { UseGuards } from '@nestjs/common';
import {
	Args,
	Context,
	Mutation,
	Parent,
	Query,
	ResolveField,
	Resolver,
} from '@nestjs/graphql';
import type { Request } from 'express';
import { Throttle } from '@nestjs/throttler';
import { MemberService } from './member.service';
import { AccountService } from './account.service';
import { Member } from '../../libs/dto/member/member';
import {
	MemberInput,
	LoginInput,
	UpdateMemberEmailInput,
	UpdateProfileInput,
	RequestPasswordResetInput,
	ResetPasswordInput,
	VerifyEmailInput,
} from '../../libs/dto/member/member.input';
import { AuthGuard } from '../../libs/auth/guards/auth.guard';
import { AuthMember } from '../../libs/auth/decorators/auth-member.decorator';
import { isMailConfigured } from '../../libs/config';

// Login/signup are brute-force/enumeration targets, so they get a much
// tighter limit than the app-wide default set in ThrottlerModule.
const AUTH_THROTTLE = { default: { limit: 5, ttl: 60_000 } };

@Resolver(() => Member)
export class MemberResolver {
	constructor(
		private readonly memberService: MemberService,
		private readonly accountService: AccountService,
	) {}

	// Whether the web app should ask this member to confirm their email: the
	// same condition EmailVerifiedGuard refuses on
	@ResolveField(() => Boolean)
	public emailConfirmationRequired(@Parent() member: Member): boolean {
		return member.memberEmailVerified === false && isMailConfigured();
	}

	@Throttle(AUTH_THROTTLE)
	@Mutation(() => Member)
	public async signup(@Args('input') input: MemberInput): Promise<Member> {
		console.log('Mutation: signup');
		return await this.memberService.signup(input);
	}

	@Throttle(AUTH_THROTTLE)
	@Mutation(() => Member)
	public async login(
		@Args('input') input: LoginInput,
		@Context() context: { req: Request },
	): Promise<Member> {
		console.log('Mutation: login');
		// req.ip, never the raw X-Forwarded-For header: a client can send any
		// value there, and a new "IP" per request would reset the lockout and
		// captcha counters every time. Express reads that header itself only
		// when TRUST_PROXY_HOPS says a real proxy is in front (see main.ts).
		return await this.memberService.login(input, context.req.ip ?? 'unknown');
	}

	// Always true for a valid address, so it can't be used to find out who has
	// an account
	@Throttle(AUTH_THROTTLE)
	@Mutation(() => Boolean)
	public async requestPasswordReset(
		@Args('input') input: RequestPasswordResetInput,
		@Context() context: { req: Request },
	): Promise<boolean> {
		console.log('Mutation: requestPasswordReset');
		return await this.accountService.requestPasswordReset(
			input,
			context.req.ip ?? 'unknown',
		);
	}

	@Throttle(AUTH_THROTTLE)
	@Mutation(() => Boolean)
	public async resetPassword(
		@Args('input') input: ResetPasswordInput,
	): Promise<boolean> {
		console.log('Mutation: resetPassword');
		return await this.accountService.resetPassword(input);
	}

	@Throttle(AUTH_THROTTLE)
	@Mutation(() => Boolean)
	public async verifyEmail(
		@Args('input') input: VerifyEmailInput,
	): Promise<boolean> {
		console.log('Mutation: verifyEmail');
		return await this.accountService.verifyEmail(input);
	}

	@Throttle(AUTH_THROTTLE)
	@Mutation(() => Boolean)
	@UseGuards(AuthGuard)
	public async resendVerificationEmail(
		@AuthMember() authMember: Member,
	): Promise<boolean> {
		console.log('Mutation: resendVerificationEmail');
		return await this.accountService.resendVerification(authMember._id);
	}

	@Query(() => Member)
	@UseGuards(AuthGuard)
	public async getMyProfile(@AuthMember() authMember: Member): Promise<Member> {
		console.log('Query: getMyProfile');
		return await this.memberService.getMember(authMember._id);
	}

	@Throttle(AUTH_THROTTLE)
	@Mutation(() => Member)
	@UseGuards(AuthGuard)
	public async updateMyEmail(
		@AuthMember() authMember: Member,
		@Args('input') input: UpdateMemberEmailInput,
	): Promise<Member> {
		console.log('Mutation: updateMyEmail');
		return await this.memberService.updateEmail(authMember._id, input);
	}

	@Mutation(() => Member)
	@UseGuards(AuthGuard)
	public async updateProfile(
		@AuthMember() authMember: Member,
		@Args('input') input: UpdateProfileInput,
	): Promise<Member> {
		console.log('Mutation: updateProfile');
		return await this.memberService.updateProfile(authMember._id, input);
	}
}
