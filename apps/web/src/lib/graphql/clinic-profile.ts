import { GRAPHQL_URL } from "@/lib/graphql/endpoint";
import type { ClinicSpecialty, MemberLang } from "@/lib/graphql/clinics";
import { REVIEWS_PER_PAGE, type ClinicReview } from "@/lib/graphql/reviews";

export interface ClinicProfile {
	clinicOwnerId: string;
	clinicName: string;
	clinicDesc: string;
	clinicAddress: string;
	clinicImages: string[];
	clinicSpecialties: ClinicSpecialty[];
	clinicLangs: MemberLang[];
	clinicRating: number;
	clinicReviewCount: number;
}

export interface ClinicProcedure {
	_id: string;
	procedureName: string;
	procedureCategory: string;
	procedureDesc: string;
	procedurePriceMin: number;
	procedurePriceMax: number;
	procedureCurrency: string;
	procedureDuration: number;
}

const GET_CLINIC_PROFILE_QUERY = `
	query GetClinicProfile($clinicId: String!, $locale: String, $reviews: ReviewsInquiry!) {
		getClinic(clinicId: $clinicId, locale: $locale) {
			clinicOwnerId
			clinicName
			clinicDesc
			clinicAddress
			clinicImages
			clinicSpecialties
			clinicLangs
			clinicRating
			clinicReviewCount
		}
		getProceduresByClinic(clinicId: $clinicId, locale: $locale) {
			total
			list {
				_id
				procedureName
				procedureCategory
				procedureDesc
				procedurePriceMin
				procedurePriceMax
				procedureCurrency
				procedureDuration
			}
		}
		getReviewsByClinic(clinicId: $clinicId, input: $reviews) {
			total
			list {
				_id
				reviewPatientId
				reviewRating
				reviewText
				createdAt
				patient {
					memberNick
					memberCountry
					memberLang
				}
			}
		}
	}
`;

// Runs server-side (this page is a Server Component), so a plain fetch is
// enough — no need for the browser-oriented Apollo Client used elsewhere.
// Returns null for both "invalid id" and "clinic not found / not verified":
// getClinic's return type is non-null, so a thrown NotFoundException/
// BadRequestException on the backend makes the whole GraphQL response's
// `data` come back null with only `errors` populated — that's our signal
// to call notFound() in the page.
export async function fetchClinicProfile(
	clinicId: string,
	locale?: string,
): Promise<{
	clinic: ClinicProfile;
	procedures: ClinicProcedure[];
	reviews: { list: ClinicReview[]; total: number };
} | null> {
	const res = await fetch(GRAPHQL_URL, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ query: GET_CLINIC_PROFILE_QUERY, variables: { clinicId, locale, reviews: { limit: REVIEWS_PER_PAGE } } }),
		cache: "no-store",
	});

	const json = (await res.json()) as {
		data: {
			getClinic: ClinicProfile;
			getProceduresByClinic: { list: ClinicProcedure[] };
			getReviewsByClinic: { list: ClinicReview[]; total: number };
		} | null;
	};

	if (!json.data) return null;

	return {
		clinic: json.data.getClinic,
		procedures: json.data.getProceduresByClinic.list,
		reviews: json.data.getReviewsByClinic,
	};
}
