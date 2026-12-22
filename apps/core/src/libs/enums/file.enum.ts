import { registerEnumType } from '@nestjs/graphql';

export enum FilePurpose {
	CLINIC_LICENSE = 'CLINIC_LICENSE', // for the clinic's owner and admins
	MEDICAL_DOCUMENT = 'MEDICAL_DOCUMENT', // for the patient and the booked clinic
}
registerEnumType(FilePurpose, { name: 'FilePurpose' });

export enum FileStatus {
	UPLOADING = 'UPLOADING', // on its way to the storage, not usable yet
	READY = 'READY',
	DELETED = 'DELETED', // gone for everyone, still to be removed from the storage
}
