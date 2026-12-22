import { Schema } from 'mongoose';
import { AccountTokenPurpose } from '../enums/account-token.enum';
import { MemberLang } from '../enums/member.enum';

// One emailed link. Only the hash of its token is stored, so a leaked
// database copy or backup can't be used to open anyone's link.
const AccountTokenSchema = new Schema({
	tokenHash: { type: String, required: true, unique: true },
	purpose: { type: String, enum: AccountTokenPurpose, required: true },
	memberId: { type: Schema.Types.ObjectId, required: true, index: true },
	// The address the link was sent to: it stops working once the member's
	// email is a different one
	email: { type: String, required: true },
	lang: { type: String, enum: MemberLang, required: true },
	expiresAt: { type: Date, required: true },
});

// MongoDB removes expired links by itself (within about a minute; the exact
// time is checked in the query that uses the link)
AccountTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default AccountTokenSchema;
