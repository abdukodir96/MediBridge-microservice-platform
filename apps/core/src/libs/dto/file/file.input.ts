import { IsEnum, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { FilePurpose } from '../../enums/file.enum';

// The form fields next to the file in POST /files
export class UploadFileInput {
	@IsEnum(FilePurpose)
	filePurpose: FilePurpose;

	// Its own field, because the name inside a multipart file part has no
	// reliable encoding: "진단서.pdf" would arrive garbled
	@IsString()
	@IsNotEmpty()
	@MaxLength(1000)
	fileName: string;
}
