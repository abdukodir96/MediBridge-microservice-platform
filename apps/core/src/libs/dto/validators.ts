import { applyDecorators } from '@nestjs/common';
import { IsUrl, MaxLength } from 'class-validator';

// Images and files are only ever uploaded to Cloudinary (see UploadService).
// Any other address would make the web app's <Image> throw — one bad URL took
// down every page listing that clinic — or load a tracker from a foreign host.
export const IsCloudinaryUrl = (options: { each?: boolean } = {}) =>
	applyDecorators(
		IsUrl(
			{
				protocols: ['https'],
				require_protocol: true,
				host_whitelist: ['res.cloudinary.com'],
			},
			{
				each: options.each,
				message: '$property must be an uploaded file (https://res.cloudinary.com/...)',
			},
		),
		MaxLength(500, { each: options.each }),
	);
