import { Field, ObjectType, Int } from '@nestjs/graphql';
import type { ObjectId } from 'mongoose';
import { MemberLang, MemberCountry } from '../../enums/member.enum';

// What anyone may see about a review's author. Reviews are public, so this is
// deliberately not Member, which carries email, phone and full name.
@ObjectType()
export class ReviewAuthor {
	@Field(() => String)
	memberNick: string;

	@Field(() => String, { nullable: true })
	memberImage?: string;

	@Field(() => MemberCountry, { nullable: true })
	memberCountry?: MemberCountry;

	@Field(() => MemberLang)
	memberLang: MemberLang;
}

@ObjectType()
export class Review {
	@Field(() => String)
	_id: ObjectId;

	@Field(() => String)
	reviewBookingId: ObjectId;

	@Field(() => String)
	reviewPatientId: ObjectId;

	@Field(() => String)
	reviewClinicId: ObjectId;

	@Field(() => Int)
	reviewRating: number;

	@Field(() => String)
	reviewText: string;

	@Field(() => Date)
	createdAt: Date;

	@Field(() => Date)
	updatedAt: Date;

	// Resolved by ReviewResolver's field resolver, not stored on the document
	@Field(() => ReviewAuthor)
	patient: ReviewAuthor;
}

// List + total count (pagination)
@ObjectType()
export class Reviews {
	@Field(() => [Review])
	list: Review[];

	@Field(() => Int)
	total: number;
}
