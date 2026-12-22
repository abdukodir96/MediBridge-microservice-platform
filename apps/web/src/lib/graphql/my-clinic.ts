import { gql } from "@apollo/client";
import type { TypedDocumentNode } from "@apollo/client";
import type { ClinicInput } from "@/lib/graphql/clinic-settings";
import type { Clinic } from "@/lib/graphql/clinics";

interface GetMyClinicData {
	getMyClinic: Clinic;
}

// No variables — the backend resolves "my clinic" from the auth token
// (@AuthMember), not from an argument.
export const GET_MY_CLINIC: TypedDocumentNode<GetMyClinicData, Record<string, never>> = gql`
	query GetMyClinic {
		getMyClinic {
			_id
			clinicName
			clinicStatus
			clinicAddress
			clinicDesc
			clinicImages
			clinicSpecialties
			clinicLangs
			clinicRating
			clinicReviewCount
			startingPrice
		}
	}
`;

// getMyClinic answers "not found" for an owner who hasn't created one yet
export const hasNoClinicYet = (error: { message: string }): boolean =>
	error.message.includes("have not created");

interface CreateClinicData {
	createClinic: Clinic;
}

// Same fields as GET_MY_CLINIC, so the result can be cached as its answer
export const CREATE_CLINIC: TypedDocumentNode<CreateClinicData, { input: ClinicInput & { clinicLicenseIds?: string[] } }> = gql`
	mutation CreateClinic($input: CreateClinicInput!) {
		createClinic(input: $input) {
			_id
			clinicName
			clinicStatus
			clinicAddress
			clinicDesc
			clinicImages
			clinicSpecialties
			clinicLangs
			clinicRating
			clinicReviewCount
			startingPrice
		}
	}
`;
