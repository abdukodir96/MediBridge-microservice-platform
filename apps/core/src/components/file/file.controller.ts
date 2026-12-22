import {
	Body,
	Controller,
	Get,
	Param,
	Post,
	Res,
	StreamableFile,
	UploadedFile,
	UseFilters,
	UseGuards,
	UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { AuthMember } from '../../libs/auth/decorators/auth-member.decorator';
import { AuthGuard } from '../../libs/auth/guards/auth.guard';
import { EmailVerifiedGuard } from '../../libs/auth/guards/email-verified.guard';
import { UploadFileInput } from '../../libs/dto/file/file.input';
import type { Member } from '../../libs/dto/member/member';
import { fileError } from '../../libs/file-error';
import { MAX_FILE_BYTES } from '../../libs/file-limits';
import { ErrorCodeFilter } from '../../libs/filters/error-code.filter';
import { FileService } from './file.service';
import { UploadLimitGuard } from './upload-limit.guard';

// The content of licenses and medical documents. REST and not GraphQL, which
// has no way to carry a file. Everything else about them is in FileResolver.
@Controller('files')
@UseFilters(ErrorCodeFilter)
export class FileController {
	constructor(private readonly fileService: FileService) {}

	@Post()
	@UseGuards(AuthGuard, EmailVerifiedGuard, UploadLimitGuard)
	// Kept in memory (no `dest`): nothing is written to this server's disk
	@UseInterceptors(
		FileInterceptor('file', {
			limits: {
				fileSize: MAX_FILE_BYTES,
				files: 1,
				fields: 2,
				fieldSize: 4096,
				parts: 3,
			},
		}),
	)
	public async uploadFile(
		@AuthMember() member: Member,
		@Body() input: UploadFileInput,
		@UploadedFile() upload?: { buffer: Buffer },
	) {
		if (!upload) throw fileError('FILE_TYPE');
		const file = await this.fileService.upload(member, input, upload.buffer);
		// Picked one by one: the record also holds the key of the stored content
		return {
			_id: String(file._id),
			fileName: file.fileName,
			fileType: file.fileType,
			fileSize: file.fileSize,
			createdAt: file.createdAt,
		};
	}

	@Get(':fileId')
	@UseGuards(AuthGuard)
	public async downloadFile(
		@AuthMember() viewer: Member,
		@Param('fileId') fileId: string,
		@Res({ passthrough: true }) res: Response,
	): Promise<StreamableFile> {
		const { file, content } = await this.fileService.open(viewer, fileId);
		// Uploaded by a stranger: always saved, never shown as a page of this
		// address, and not kept in any cache
		res.set({
			'Cache-Control': 'private, no-store',
			'Content-Security-Policy': "default-src 'none'; sandbox",
			'X-Content-Type-Options': 'nosniff',
		});
		return new StreamableFile(content, {
			type: 'application/octet-stream',
			disposition: `attachment; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
			length: file.fileSize,
		});
	}
}
