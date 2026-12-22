import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { accountError } from '../../libs/account-error';

interface RateLimitDocument {
	key: string;
	count: number;
	expiresAt: Date;
}

// Limits per email address or IP that hold across restarts and several Core
// instances. @Throttle can't do this: it only knows the caller's IP and
// counts in memory.
@Injectable()
export class RateLimitService {
	constructor(
		@InjectModel('RateLimit')
		private readonly rateLimitModel: Model<RateLimitDocument>,
	) {}

	// Counts one request; throws TOO_MANY_REQUESTS above the limit
	public async hit(
		key: string,
		limit: number,
		windowSeconds: number,
	): Promise<void> {
		const count = await this.increment(key, windowSeconds).catch((err) => {
			// Two first requests for the same key at once: the slower insert hits
			// the unique index, and the document exists by now
			if ((err as { code?: number }).code !== 11000) throw err;
			return this.increment(key, windowSeconds);
		});
		if (count > limit) throw accountError('TOO_MANY_REQUESTS');
	}

	// One atomic step, so simultaneous requests can't slip under the limit
	private async increment(key: string, windowSeconds: number): Promise<number> {
		const active = { $gt: ['$expiresAt', '$$NOW'] };
		const record = await this.rateLimitModel
			.findOneAndUpdate(
				{ key },
				[
					{
						$set: {
							count: { $cond: [active, { $add: ['$count', 1] }, 1] },
							expiresAt: {
								$cond: [
									active,
									'$expiresAt',
									{ $add: ['$$NOW', windowSeconds * 1000] },
								],
							},
						},
					},
				],
				{ upsert: true, new: true, updatePipeline: true },
			)
			.exec();
		return record.count;
	}
}
