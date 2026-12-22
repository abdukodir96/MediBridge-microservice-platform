import { Type } from 'class-transformer';
import { IsMongoId, IsNotEmpty, IsString, ValidateNested } from 'class-validator';
import {
	LoginInput,
	RequestPasswordResetInput,
	UpdateMemberEmailInput,
} from './member.input';

// TCP payloads. They must be classes: ValidationPipe skips plain type
// literals, so the nested input would otherwise reach the service unchecked.
export class LoginPayload {
	@IsNotEmpty()
	@ValidateNested()
	@Type(() => LoginInput)
	input: LoginInput;

	@IsNotEmpty()
	@IsString()
	ipAddress: string;
}

export class RequestPasswordResetPayload {
	@IsNotEmpty()
	@ValidateNested()
	@Type(() => RequestPasswordResetInput)
	input: RequestPasswordResetInput;

	@IsNotEmpty()
	@IsString()
	ipAddress: string;
}

export class UpdateMemberEmailPayload {
	@IsMongoId()
	memberId: string;

	@IsNotEmpty()
	@ValidateNested()
	@Type(() => UpdateMemberEmailInput)
	input: UpdateMemberEmailInput;
}
