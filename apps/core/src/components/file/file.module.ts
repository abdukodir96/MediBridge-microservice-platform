import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import BookingSchema from '../../libs/schema/booking.model';
import ClinicSchema from '../../libs/schema/clinic.model';
import PrivateFileSchema from '../../libs/schema/private-file.model';
import RateLimitSchema from '../../libs/schema/rate-limit.model';
import { AuthModule } from '../auth/auth.module';
import { RateLimitService } from '../auth/rate-limit.service';
import { UploadModule } from '../upload/upload.module';
import { FileCleanupService } from './file-cleanup.service';
import { FileController } from './file.controller';
import {
	BookingDocumentsResolver,
	ClinicLicensesResolver,
	FileResolver,
} from './file.resolver';
import { FileService } from './file.service';

@Module({
	imports: [
		MongooseModule.forFeature([
			{ name: 'PrivateFile', schema: PrivateFileSchema },
			{ name: 'Booking', schema: BookingSchema },
			{ name: 'Clinic', schema: ClinicSchema },
			{ name: 'RateLimit', schema: RateLimitSchema },
		]),
		AuthModule,
		UploadModule,
	],
	controllers: [FileController],
	providers: [
		FileService,
		FileCleanupService,
		RateLimitService,
		FileResolver,
		BookingDocumentsResolver,
		ClinicLicensesResolver,
	],
	exports: [FileService],
})
export class FileModule {}
