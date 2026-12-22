import { Inject, UseGuards } from '@nestjs/common';
import { Args, Context, Mutation, Query, Resolver } from '@nestjs/graphql';
import { ClientProxy } from '@nestjs/microservices';
import type { Request } from 'express';
import { Throttle } from '@nestjs/throttler';
import { sendToCore } from '../libs/core-request';
import {
	Member,
	MemberInput,
	LoginInput,
	UpdateMemberEmailInput,
	RequestPasswordResetInput,
	ResetPasswordInput,
	VerifyEmailInput,
} from './dto/member.dto';
import {
	GatewayAuthGuard,
	type GatewayAuthMember,
} from '../auth/gateway-auth.guard';
import { AuthMember } from '../auth/auth-member.decorator';

// Same limit as Core's own login/signup
const AUTH_THROTTLE = { default: { limit: 5, ttl: 60_000 } };

// The TCP transport JSON-serializes the RPC response, which turns Date
// fields into ISO strings — but the GraphQL DateTime scalar's serialize()
// requires an actual Date instance (a string makes it return null and trip
// the non-nullable field check). Parse them back before returning.
const toMember = (raw: any): Member => ({
	...raw,
	createdAt: new Date(raw.createdAt),
	updatedAt: new Date(raw.updatedAt),
});

@Resolver()
export class MemberResolver {
	constructor(
		@Inject('CORE_SERVICE') private readonly coreClient: ClientProxy,
	) {}

	@Throttle(AUTH_THROTTLE)
	@Mutation(() => Member)
	public async signup(@Args('input') input: MemberInput): Promise<Member> {
		console.log('Gateway: signup → TCP → Core');
		const result = await sendToCore(this.coreClient, 'member.signup', input);
		return toMember(result);
	}

	@Throttle(AUTH_THROTTLE)
	@Mutation(() => Member)
	public async login(
		@Args('input') input: LoginInput,
		@Context() context: { req: Request },
	): Promise<Member> {
		console.log('Gateway: login → TCP → Core');
		const result = await sendToCore(this.coreClient, 'member.login', {
			input,
			ipAddress: context.req.ip ?? 'unknown',
		});
		return toMember(result);
	}

	@Query(() => Member)
	@UseGuards(GatewayAuthGuard)
	public async getMyProfile(
		@AuthMember() authMember: GatewayAuthMember,
	): Promise<Member> {
		const result = await sendToCore(
			this.coreClient,
			'member.getMyProfile',
			authMember._id,
		);
		return toMember(result);
	}

	@Throttle(AUTH_THROTTLE)
	@Mutation(() => Boolean)
	public async requestPasswordReset(
		@Args('input') input: RequestPasswordResetInput,
		@Context() context: { req: Request },
	): Promise<boolean> {
		return await sendToCore(this.coreClient, 'member.requestPasswordReset', {
			input,
			ipAddress: context.req.ip ?? 'unknown',
		});
	}

	@Throttle(AUTH_THROTTLE)
	@Mutation(() => Boolean)
	public async resetPassword(
		@Args('input') input: ResetPasswordInput,
	): Promise<boolean> {
		return await sendToCore(this.coreClient, 'member.resetPassword', input);
	}

	@Throttle(AUTH_THROTTLE)
	@Mutation(() => Boolean)
	public async verifyEmail(
		@Args('input') input: VerifyEmailInput,
	): Promise<boolean> {
		return await sendToCore(this.coreClient, 'member.verifyEmail', input);
	}

	@Throttle(AUTH_THROTTLE)
	@Mutation(() => Boolean)
	@UseGuards(GatewayAuthGuard)
	public async resendVerificationEmail(
		@AuthMember() authMember: GatewayAuthMember,
	): Promise<boolean> {
		return await sendToCore(
			this.coreClient,
			'member.resendVerificationEmail',
			authMember._id,
		);
	}

	@Throttle(AUTH_THROTTLE)
	@Mutation(() => Member)
	@UseGuards(GatewayAuthGuard)
	public async updateMyEmail(
		@AuthMember() authMember: GatewayAuthMember,
		@Args('input') input: UpdateMemberEmailInput,
	): Promise<Member> {
		const result = await sendToCore(this.coreClient, 'member.updateMyEmail', {
			memberId: authMember._id,
			input,
		});
		return toMember(result);
	}

	// GraphQL requires at least one Query
	@Query(() => String)
	public healthCheck(): string {
		return 'Gateway OK';
	}
}
