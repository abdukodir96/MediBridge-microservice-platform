import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';

// Reads what the guards attached to the request object itself — never to
// req.body, which the client controls (an "authMember" key in the JSON body
// would otherwise be trusted wherever the guard is optional).
export const AuthMember = createParamDecorator(
	(data: string, context: ExecutionContext) => {
		const gqlContext = GqlExecutionContext.create(context);
		const authMember = gqlContext.getContext().req.authMember;

		return data ? authMember?.[data] : authMember;
	},
);
