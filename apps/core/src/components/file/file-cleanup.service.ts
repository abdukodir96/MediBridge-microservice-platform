import {
	Injectable,
	Logger,
	OnModuleDestroy,
	OnModuleInit,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Booking } from '../../libs/dto/booking/booking';
import { Clinic } from '../../libs/dto/clinic/clinic';
import { PrivateFile } from '../../libs/dto/file/file';
import { BookingStatus } from '../../libs/enums/booking.enum';
import { FileStatus } from '../../libs/enums/file.enum';
import { FileService } from './file.service';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

// How long files are kept. Change the numbers here.
const UNSUBMITTED_FILES = DAY;
// Counted from the preferred date or the last change of the booking,
// whichever is later. A cancelled booking's files go with the next run.
const MEDICAL_DOCUMENTS = 90 * DAY;

// Soon after the start too, for servers that never run for a whole hour
const FIRST_RUN_AFTER = 60 * 1000;
const RUN_EVERY = HOUR;
const FILES_PER_RUN = 500;

// Removes files nobody needs any more. Several Core instances can run it at
// the same time: each step is safe to repeat.
@Injectable()
export class FileCleanupService implements OnModuleInit, OnModuleDestroy {
	private readonly logger = new Logger(FileCleanupService.name);
	private timer: NodeJS.Timeout;

	constructor(
		@InjectModel('PrivateFile') private readonly fileModel: Model<PrivateFile>,
		@InjectModel('Booking') private readonly bookingModel: Model<Booking>,
		@InjectModel('Clinic') private readonly clinicModel: Model<Clinic>,
		private readonly fileService: FileService,
	) {}

	public onModuleInit(): void {
		this.schedule(FIRST_RUN_AFTER);
	}

	public onModuleDestroy(): void {
		clearTimeout(this.timer);
	}

	private schedule(delay: number): void {
		this.timer = setTimeout(() => {
			void this.run()
				.catch((err: Error) =>
					this.logger.error(`File cleanup failed: ${err.message}`),
				)
				.finally(() => this.schedule(RUN_EVERY));
		}, delay);
		this.timer.unref();
	}

	public async run(now = Date.now()): Promise<void> {
		await this.markUnfinished(now);
		await this.markWithoutParent(now);
		await this.markPastRetention(now);

		const files = await this.fileModel
			.find({ fileStatus: FileStatus.DELETED })
			.sort({ updatedAt: 1 })
			.limit(FILES_PER_RUN)
			.select<PrivateFile>('+fileKey')
			.exec();
		for (const file of files) await this.fileService.erase(file);
	}

	// Uploads that broke off, and files of a form that was never submitted
	private async markUnfinished(now: number): Promise<void> {
		await this.fileModel
			.updateMany(
				{
					$or: [
						{
							fileStatus: FileStatus.UPLOADING,
							updatedAt: { $lt: new Date(now - HOUR) },
						},
						{
							fileStatus: FileStatus.READY,
							fileBookingId: null,
							fileClinicId: null,
							updatedAt: { $lt: new Date(now - UNSUBMITTED_FILES) },
						},
					],
				},
				{ fileStatus: FileStatus.DELETED },
			)
			.exec();
	}

	// Core stopped after attaching the files and before saving the booking or
	// clinic itself. A day of patience, because that save may be under way.
	private async markWithoutParent(now: number): Promise<void> {
		const settled = { updatedAt: { $lt: new Date(now - UNSUBMITTED_FILES) } };
		for (const [field, parent] of [
			['fileBookingId', this.bookingModel],
			['fileClinicId', this.clinicModel],
		] as const) {
			await this.markMatching(field, parent.collection.name, {
				...settled,
				parent: { $size: 0 },
			});
		}
	}

	private async markPastRetention(now: number): Promise<void> {
		const past = { $lt: new Date(now - MEDICAL_DOCUMENTS) };
		await this.markMatching(
			'fileBookingId',
			this.bookingModel.collection.name,
			{
				$or: [
					{ 'parent.bookingStatus': BookingStatus.CANCELLED },
					{
						'parent.bookingPreferredDate': past,
						'parent.updatedAt': past,
					},
				],
			},
		);
	}

	private async markMatching(
		field: 'fileBookingId' | 'fileClinicId',
		from: string,
		condition: object,
	): Promise<void> {
		const files = await this.fileModel
			.aggregate<{ _id: PrivateFile['_id'] }>([
				{ $match: { fileStatus: FileStatus.READY, [field]: { $ne: null } } },
				{
					$lookup: {
						from,
						localField: field,
						foreignField: '_id',
						as: 'parent',
					},
				},
				{ $match: condition },
				{ $project: { _id: 1 } },
				{ $limit: FILES_PER_RUN },
			])
			.exec();
		if (!files.length) return;
		await this.fileModel
			.updateMany(
				{ _id: { $in: files.map((file) => file._id) } },
				{ fileStatus: FileStatus.DELETED },
			)
			.exec();
	}
}
