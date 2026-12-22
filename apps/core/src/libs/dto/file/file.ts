import { Field, Int, ObjectType } from '@nestjs/graphql';
import type { ObjectId } from 'mongoose';
import type { FilePurpose, FileStatus } from '../../enums/file.enum';

// The fields without @Field stay on the server
@ObjectType()
export class PrivateFile {
	@Field(() => String)
	_id: ObjectId;

	@Field(() => String)
	fileName: string;

	@Field(() => String)
	fileType: string;

	@Field(() => Int)
	fileSize: number;

	@Field(() => Date)
	createdAt: Date;

	filePurpose: FilePurpose;
	fileStatus: FileStatus;
	fileOwnerId: ObjectId;
	fileBookingId: ObjectId | null;
	fileClinicId: ObjectId | null;
	fileKey: string;
	updatedAt: Date;
}
