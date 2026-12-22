import { ExecutionContext } from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import type { Request } from 'express';
import type { Member } from '../dto/member/member';

export type AuthRequest = Request & { authMember?: Member };

// The HTTP request behind a GraphQL resolver or a REST route (/files), so the
// guards work for both
export const getRequest = (context: ExecutionContext): AuthRequest =>
	context.getType<string>() === 'graphql'
		? GqlExecutionContext.create(context).getContext<{ req: AuthRequest }>().req
		: context.switchToHttp().getRequest<AuthRequest>();
