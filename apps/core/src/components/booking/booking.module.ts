import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { BookingResolver } from './booking.resolver';
import { BookingService } from './booking.service';
import BookingSchema from '../../libs/schema/booking.model';
import ClinicSchema from '../../libs/schema/clinic.model';
import ProcedureSchema from '../../libs/schema/procedure.model';
import { AuthModule } from '../auth/auth.module';
import { MemberModule } from '../member/member.module';
import { ClinicModule } from '../clinic/clinic.module';
import { ProcedureModule } from '../procedure/procedure.module';
import { FileModule } from '../file/file.module';

@Module({
	imports: [
		MongooseModule.forFeature([
			{ name: 'Booking', schema: BookingSchema },
			{ name: 'Clinic', schema: ClinicSchema },
			{ name: 'Procedure', schema: ProcedureSchema },
		]),
		AuthModule, // RolesGuard/AuthGuard depend on AuthService
		// For the Booking type's patient/clinic/procedure field resolvers
		MemberModule,
		ClinicModule,
		ProcedureModule,
		FileModule, // for the patient's documents
		// Async, so PAYMENT_TCP_* values that come from a .env file are already
		// loaded when they are read (this file is imported before ConfigModule)
		ClientsModule.registerAsync([
			{
				name: 'PAYMENT_SERVICE',
				imports: [ConfigModule],
				inject: [ConfigService],
				useFactory: (config: ConfigService) => ({
					transport: Transport.TCP,
					options: {
						host: config.get<string>('PAYMENT_TCP_HOST') || 'localhost',
						port: Number(config.get<string>('PAYMENT_TCP_PORT')) || 3004,
					},
				}),
			},
		]),
	],
	providers: [BookingResolver, BookingService],
	exports: [BookingService],
})
export class BookingModule {}
