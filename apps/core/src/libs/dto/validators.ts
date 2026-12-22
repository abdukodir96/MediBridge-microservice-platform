import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsUrl, MaxLength } from 'class-validator';

// Runs before the length checks, so "   " doesn't pass as a name
export const Trim = () =>
	Transform(({ value }: { value: unknown }) =>
		typeof value === 'string' ? value.trim() : value,
	);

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
