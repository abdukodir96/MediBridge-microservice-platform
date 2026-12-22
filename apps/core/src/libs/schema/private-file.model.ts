import { Schema } from 'mongoose';
import { FilePurpose, FileStatus } from '../enums/file.enum';

// A license or medical document. The content lives in the private part of the
// file storage; this record decides who may open it (see FileService).
const PrivateFileSchema = new Schema(
	{
		filePurpose: { type: String, enum: FilePurpose, required: true },
		fileStatus: {
			type: String,
			enum: FileStatus,
			default: FileStatus.UPLOADING,
		},
		// Whoever uploaded it
		fileOwnerId: {
			type: Schema.Types.ObjectId,
			ref: 'Member',
			required: true,
			index: true,
		},
		// Where it belongs. Both empty: uploaded, but the form it was chosen in
		// has not been submitted (yet).
		fileBookingId: {
			type: Schema.Types.ObjectId,
			ref: 'Booking',
			default: null,
			index: true,
		},
		fileClinicId: {
			type: Schema.Types.ObjectId,
			ref: 'Clinic',
			default: null,
			index: true,
		},
		fileName: { type: String, required: true },
		fileType: { type: String, required: true }, // taken from the content
		fileSize: { type: Number, required: true },
		// Its name in the storage: random, and never sent to a browser
		fileKey: { type: String, required: true, select: false },
	},
	{ timestamps: true },
);

PrivateFileSchema.index({ fileStatus: 1, updatedAt: 1 }); // for the cleanup

export default PrivateFileSchema;
