import { Schema } from 'mongoose';

// A counter for one key (an email address or an IP) in one time window
const RateLimitSchema = new Schema({
	key: { type: String, required: true, unique: true },
	count: { type: Number, required: true },
	expiresAt: { type: Date, required: true },
});

RateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default RateLimitSchema;
