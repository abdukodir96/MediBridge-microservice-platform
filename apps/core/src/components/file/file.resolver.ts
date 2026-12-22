import { UseGuards } from '@nestjs/common';
import {
	Args,
	Mutation,
	Parent,
	ResolveField,
	Resolver,
} from '@nestjs/graphql';
import type { ObjectId } from 'mongoose';
import { AuthMember } from '../../libs/auth/decorators/auth-member.decorator';
import { AuthGuard } from '../../libs/auth/guards/auth.guard';
import { Booking } from '../../libs/dto/booking/booking';
import { Clinic } from '../../libs/dto/clinic/clinic';
import { PrivateFile } from '../../libs/dto/file/file';
import { Member } from '../../libs/dto/member/member';
import { FileService } from './file.service';

@Resolver()
export class FileResolver {
	constructor(private readonly fileService: FileService) {}

	// Whoever uploaded it — also takes it away from the clinic or admin
	@UseGuards(AuthGuard)
	@Mutation(() => Boolean)
	public async deleteFile(
		@Args('fileId') fileId: string,
		@AuthMember('_id') ownerId: ObjectId,
	): Promise<boolean> {
		console.log('Mutation: deleteFile');
		return await this.fileService.delete(ownerId, fileId);
	}
}

@Resolver(() => Booking)
export class BookingDocumentsResolver {
	constructor(private readonly fileService: FileService) {}

	// Empty for anyone but the patient and the booked clinic
	@ResolveField('documents', () => [PrivateFile])
	async resolveDocuments(
		@Parent() booking: Booking,
		@AuthMember() viewer: Member,
	): Promise<PrivateFile[]> {
		return await this.fileService.getBookingDocuments(viewer, booking);
	}
}

@Resolver(() => Clinic)
export class ClinicLicensesResolver {
	constructor(private readonly fileService: FileService) {}

	// Guards don't run on field resolvers, and getClinic is public: refused
	// unless the caller is an admin or the owner (same as `owner`)
	@ResolveField('licenses', () => [PrivateFile])
	async resolveLicenses(
		@Parent() clinic: Clinic,
		@AuthMember() viewer?: Member,
	): Promise<PrivateFile[]> {
		return await this.fileService.getClinicLicenses(viewer, clinic);
	}
}
