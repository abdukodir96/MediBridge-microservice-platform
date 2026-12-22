import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { getRequest } from '../../libs/auth/request';
import { RateLimitService } from '../auth/rate-limit.service';

const UPLOADS_PER_MEMBER = 30;
const WINDOW_SECONDS = 60 * 60;

// A guard, because guards run before the file is read. Put it after AuthGuard.
@Injectable()
export class UploadLimitGuard implements CanActivate {
	constructor(private readonly rateLimit: RateLimitService) {}

	async canActivate(context: ExecutionContext): Promise<boolean> {
		const memberId = String(getRequest(context).authMember?._id);
		await this.rateLimit.hit(
			`upload:${memberId}`,
			UPLOADS_PER_MEMBER,
			WINDOW_SECONDS,
		);
		return true;
	}
}
