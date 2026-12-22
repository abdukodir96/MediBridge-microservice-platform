import { ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { randomUUID } from 'crypto';
import { isValidObjectId, Model, ObjectId } from 'mongoose';
import type { Readable } from 'stream';
import { Booking } from '../../libs/dto/booking/booking';
import { Clinic } from '../../libs/dto/clinic/clinic';
import { PrivateFile } from '../../libs/dto/file/file';
import { UploadFileInput } from '../../libs/dto/file/file.input';
import { Member } from '../../libs/dto/member/member';
import { BookingStatus } from '../../libs/enums/booking.enum';
import { ClinicStatus } from '../../libs/enums/clinic.enum';
import { FilePurpose, FileStatus } from '../../libs/enums/file.enum';
import { MemberType } from '../../libs/enums/member.enum';
import { fileError } from '../../libs/file-error';
import { MAX_FILES_PER_CLINIC, MAX_LOOSE_FILES } from '../../libs/file-limits';
import { detectFileKind, safeFileName } from '../../libs/file-type';
import { UploadService } from '../upload/upload.service';

const UPLOADER: Record<FilePurpose, MemberType> = {
	[FilePurpose.CLINIC_LICENSE]: MemberType.CLINIC,
	[FilePurpose.MEDICAL_DOCUMENT]: MemberType.PATIENT,
};

type Viewer = Pick<Member, '_id' | 'memberType'>;
type Target = { fileBookingId: ObjectId } | { fileClinicId: ObjectId };

const LOOSE = { fileBookingId: null, fileClinicId: null };

// Null for anything that can't be an id, so the lookup finds nothing
const toId = (id: string): ObjectId | null =>
	isValidObjectId(id) ? (id as unknown as ObjectId) : null;

const isSame = (a: unknown, b: unknown): boolean =>
	Boolean(a) && String(a) === String(b);

// Licenses and medical documents: who may add, open and delete them. Every
// answer to "may this member see it?" is in this file.
//
// - A medical document is for the patient who uploaded it and the clinic of
//   that booking. The clinic loses it when the booking is cancelled or the
//   clinic is no longer verified. Admins can't open it.
// - A license is for the clinic's owner and admins.
@Injectable()
export class FileService {
	private readonly logger = new Logger(FileService.name);

	constructor(
		@InjectModel('PrivateFile') private readonly fileModel: Model<PrivateFile>,
		@InjectModel('Booking') private readonly bookingModel: Model<Booking>,
		@InjectModel('Clinic') private readonly clinicModel: Model<Clinic>,
		private readonly uploads: UploadService,
	) {}

	public async upload(
		member: Member,
		{ filePurpose, fileName }: UploadFileInput,
		content: Buffer,
	): Promise<PrivateFile> {
		if (member.memberType !== UPLOADER[filePurpose]) {
			throw new ForbiddenException('Your account cannot upload this document');
		}
		const kind = detectFileKind(content);
		if (!kind) throw fileError('FILE_TYPE');
		if (!this.uploads.configured) throw fileError('STORAGE_UNAVAILABLE');

		// An owner who already has a clinic adds the license to it right away.
		// The files of a form are attached when it is submitted.
		const clinic =
			filePurpose === FilePurpose.CLINIC_LICENSE
				? await this.clinicModel.findOne({ clinicOwnerId: member._id }).exec()
				: null;
		await this.assertRoomForOneMore(member._id, filePurpose, clinic);

		// The record comes first, so whatever reaches the storage is known here
		// and the cleanup can find it even if Core stops in between
		const file = await this.fileModel.create({
			filePurpose,
			fileOwnerId: member._id,
			fileClinicId: clinic?._id ?? null,
			fileName: safeFileName(fileName, kind),
			fileType: kind.type,
			fileSize: content.length,
			fileKey: randomUUID(),
		});
		try {
			await this.uploads.savePrivateFile(file.fileKey, content);
		} catch (err) {
			this.logger.error(
				`Upload of file ${String(file._id)} failed: ${(err as Error).message}`,
			);
			// Left to the cleanup: after a timeout the content may still arrive
			await this.fileModel
				.updateOne({ _id: file._id }, { fileStatus: FileStatus.DELETED })
				.exec();
			throw fileError('STORAGE_UNAVAILABLE');
		}
		const ready = await this.fileModel
			.findOneAndUpdate(
				{ _id: file._id, fileStatus: FileStatus.UPLOADING },
				{ fileStatus: FileStatus.READY },
				{ new: true },
			)
			.exec();
		if (!ready) throw fileError('STORAGE_UNAVAILABLE');
		return ready;
	}

	// Checked at every download. "Not found" also when it exists but isn't for
	// this member, so ids can't be tried out.
	public async open(
		viewer: Viewer,
		fileId: string,
	): Promise<{ file: PrivateFile; content: Readable }> {
		const _id = toId(fileId);
		const file =
			_id &&
			(await this.fileModel
				.findOne({ _id, fileStatus: FileStatus.READY })
				.select<PrivateFile>('+fileKey')
				.exec());
		if (!file || !(await this.canOpen(viewer, file))) {
			throw fileError('FILE_NOT_FOUND');
		}
		try {
			return {
				file,
				content: await this.uploads.openPrivateFile(file.fileKey),
			};
		} catch (err) {
			this.logger.error(
				`Opening file ${String(file._id)} failed: ${(err as Error).message}`,
			);
			throw fileError('STORAGE_UNAVAILABLE');
		}
	}

	// Only whoever uploaded it
	public async delete(ownerId: ObjectId, fileId: string): Promise<boolean> {
		const _id = toId(fileId);
		const file =
			_id &&
			(await this.fileModel
				.findOneAndUpdate(
					{ _id, fileOwnerId: ownerId, fileStatus: FileStatus.READY },
					{ fileStatus: FileStatus.DELETED },
					{ new: true },
				)
				.select<PrivateFile>('+fileKey')
				.exec());
		if (!file) throw fileError('FILE_NOT_FOUND');
		await this.erase(file);
		return true;
	}

	// Gives uploaded files to the booking or clinic they were chosen for. All
	// or nothing, and only the member's own files that belong nowhere yet.
	public async attach(
		ownerId: ObjectId,
		filePurpose: FilePurpose,
		fileIds: string[],
		target: Target,
	): Promise<void> {
		if (!fileIds.length) return;
		const { modifiedCount } = await this.fileModel
			.updateMany(
				{
					_id: { $in: fileIds as unknown as ObjectId[] },
					fileOwnerId: ownerId,
					filePurpose,
					fileStatus: FileStatus.READY,
					...LOOSE,
				},
				target,
			)
			.exec();
		if (modifiedCount !== fileIds.length) {
			await this.detach(target);
			throw fileError('FILE_UNAVAILABLE');
		}
	}

	// Undoes attach() when the booking or clinic could not be created
	public async detach(target: Target): Promise<void> {
		await this.fileModel.updateMany(target, LOOSE).exec();
	}

	public async getBookingDocuments(
		viewer: Viewer,
		booking: Booking,
	): Promise<PrivateFile[]> {
		const allowed =
			isSame(booking.bookingPatientId, viewer._id) ||
			(await this.isBookedClinic(viewer, booking));
		return allowed ? await this.list({ fileBookingId: booking._id }) : [];
	}

	public async getClinicLicenses(
		viewer: Viewer | undefined,
		clinic: Clinic,
	): Promise<PrivateFile[]> {
		const allowed =
			viewer?.memberType === MemberType.ADMIN ||
			isSame(clinic.clinicOwnerId, viewer?._id);
		if (!allowed) throw new ForbiddenException('Licenses are not public');
		return await this.list({ fileClinicId: clinic._id });
	}

	// Removes the content and then the record. If the storage doesn't answer,
	// the record stays DELETED and the cleanup tries again.
	public async erase(file: PrivateFile): Promise<void> {
		try {
			await this.uploads.deletePrivateFile(file.fileKey);
			await this.fileModel.deleteOne({ _id: file._id }).exec();
		} catch (err) {
			this.logger.error(
				`Erasing file ${String(file._id)} failed, it will be tried again: ` +
					(err as Error).message,
			);
		}
	}

	private async canOpen(viewer: Viewer, file: PrivateFile): Promise<boolean> {
		if (isSame(file.fileOwnerId, viewer._id)) return true;
		if (file.filePurpose === FilePurpose.CLINIC_LICENSE) {
			return viewer.memberType === MemberType.ADMIN && !!file.fileClinicId;
		}
		if (!file.fileBookingId) return false;
		const booking = await this.bookingModel.findById(file.fileBookingId).exec();
		return !!booking && (await this.isBookedClinic(viewer, booking));
	}

	private async isBookedClinic(
		viewer: Viewer,
		booking: Booking,
	): Promise<boolean> {
		if (
			viewer.memberType !== MemberType.CLINIC ||
			booking.bookingStatus === BookingStatus.CANCELLED
		) {
			return false;
		}
		const clinic = await this.clinicModel
			.exists({
				_id: booking.bookingClinicId,
				clinicOwnerId: viewer._id,
				clinicStatus: ClinicStatus.VERIFIED,
			})
			.exec();
		return clinic !== null;
	}

	private async list(target: Target): Promise<PrivateFile[]> {
		return await this.fileModel
			.find({ ...target, fileStatus: FileStatus.READY })
			.sort({ createdAt: 1, _id: 1 })
			.exec();
	}

	private async assertRoomForOneMore(
		fileOwnerId: ObjectId,
		filePurpose: FilePurpose,
		clinic: Clinic | null,
	): Promise<void> {
		const count = await this.fileModel
			.countDocuments({
				...(clinic
					? { fileClinicId: clinic._id }
					: { fileOwnerId, filePurpose, ...LOOSE }),
				fileStatus: { $ne: FileStatus.DELETED },
			})
			.exec();
		if (count >= (clinic ? MAX_FILES_PER_CLINIC : MAX_LOOSE_FILES)) {
			throw fileError('FILE_LIMIT');
		}
	}
}
