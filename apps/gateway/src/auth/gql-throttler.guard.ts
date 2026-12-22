import { ExecutionContext, Injectable } from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import { ThrottlerGuard } from '@nestjs/throttler';

// Same as Core's guard: ThrottlerGuard expects an HTTP context, which is
// empty for GraphQL resolvers.
@Injectable()
export class GqlThrottlerGuard extends ThrottlerGuard {
	protected getRequestResponse(context: ExecutionContext) {
		const ctx = GqlExecutionContext.create(context).getContext();
		return { req: ctx.req, res: ctx.req.res };
	}
}
