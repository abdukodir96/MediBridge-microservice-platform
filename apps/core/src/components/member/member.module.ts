import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { MemberResolver } from './member.resolver';
import { MemberController } from './member.controller';
import { MemberService } from './member.service';
import MemberSchema from '../../libs/schema/member.model';
import LoginAttemptSchema from '../../libs/schema/login-attempt.model';
import AccountTokenSchema from '../../libs/schema/account-token.model';
import RateLimitSchema from '../../libs/schema/rate-limit.model';
import { AuthModule } from '../auth/auth.module';
import { LoginProtectionService } from '../auth/login-protection.service';
import { AccountTokenService } from '../auth/account-token.service';
import { RateLimitService } from '../auth/rate-limit.service';
import { MailModule } from '../mail/mail.module';
import { AccountService } from './account.service';

@Module({
	imports: [
		MongooseModule.forFeature([
			{ name: 'Member', schema: MemberSchema },
			{ name: 'LoginAttempt', schema: LoginAttemptSchema },
			{ name: 'AccountToken', schema: AccountTokenSchema },
			{ name: 'RateLimit', schema: RateLimitSchema },
		]),
		AuthModule,
		MailModule,
	],
	controllers: [MemberController],
	providers: [
		MemberResolver,
		MemberService,
		AccountService,
		AccountTokenService,
		RateLimitService,
		LoginProtectionService,
	],
	exports: [MemberService],
})
export class MemberModule {}
