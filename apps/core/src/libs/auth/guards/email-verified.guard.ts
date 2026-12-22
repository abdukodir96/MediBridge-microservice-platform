import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import { Member } from '../../dto/member/member';
import { accountError } from '../../account-error';
import { isMailConfigured } from '../../config';

// For actions that reach other people (a booking request, a new clinic): the
// member must have confirmed their email first. Put it after AuthGuard or
// RolesGuard, which load the member.
//
// Only an explicit `false` is refused, so accounts from before email
// confirmation existed (no value) keep working. And nobody is refused while
// mail is not configured, because they would have no way to confirm.
@Injectable()
export class EmailVerifiedGuard implements CanActivate {
	canActivate(context: ExecutionContext): boolean {
		const { req } = GqlExecutionContext.create(context).getContext<{
			req: { authMember?: Member };
		}>();
		if (req.authMember?.memberEmailVerified === false && isMailConfigured()) {
			throw accountError('EMAIL_NOT_VERIFIED');
		}
		return true;
	}
}
