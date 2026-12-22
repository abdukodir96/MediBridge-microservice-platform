"use client";

import {
  clinicNavigation,
  DashboardSidebar,
} from "@/components/dashboard-screen";
import { Pagination } from "@/components/pagination";
import { ReviewCard, StarRating } from "@/components/review-card";
import { useProfileImage } from "@/components/use-profile-image";
import { useClinic } from "@/context/clinic-context";
import { useQuery } from "@apollo/client/react";
import { GET_REVIEWS_BY_CLINIC } from "@/lib/graphql/reviews";

const REVIEWS_PER_PAGE = 3;

export function ClinicReviewsScreen({ requestedPage }: { requestedPage: number }) {
  const profileImage = useProfileImage();
  const { clinic } = useClinic();

  const { data, loading, error } = useQuery(GET_REVIEWS_BY_CLINIC, {
    variables: { clinicId: clinic._id, input: { page: requestedPage, limit: REVIEWS_PER_PAGE } },
  });

  // getReviewsByClinic filters to VERIFIED clinics (same visibility rule as
  // getClinic/getProceduresByClinic), so a not-yet-verified clinic's own
  // Reviews page would otherwise show a raw "Clinic not found" error — but a
  // PENDING clinic structurally can't have reviews yet (no patient can find
  // or book it), so treat that specific case as "no reviews" instead of an
  // error, rather than adding an owner-scoped getMyReviews query for it.
  const isNotYetVerified = Boolean(error) && clinic.clinicStatus !== "VERIFIED";

  const reviews = isNotYetVerified ? [] : data?.getReviewsByClinic.list ?? [];
  const total = isNotYetVerified ? 0 : data?.getReviewsByClinic.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / REVIEWS_PER_PAGE));
  const currentPage = Math.min(Math.max(1, requestedPage), totalPages);

  return (
    <main className="flex-1 bg-white py-4 lg:py-5">
      <div className="grid grid-cols-1 min-h-[790px] w-full overflow-hidden border border-brand-line bg-white lg:grid-cols-[310px_minmax(0,1fr)]">
        <DashboardSidebar
          role="clinic"
          navigation={clinicNavigation}
          profileImage={profileImage}
          activeLabel="Reviews"
          identityName={clinic.clinicName}
        />

        <section className="min-w-0 px-5 py-7 sm:px-8 lg:px-10 lg:py-9">
          <header>
            <h1 className="font-serif text-[30px] font-semibold leading-tight text-brand-teal-900 sm:text-[36px]">
              Reviews
            </h1>
            <p className="mt-1.5 text-sm text-brand-muted sm:text-base">
              What patients are saying about {clinic.clinicName}.
            </p>
          </header>

          <section
            aria-label="Clinic rating summary"
            className="mt-7 flex items-center gap-6 rounded-2xl border border-brand-line bg-white p-5 sm:gap-8 sm:p-7"
          >
            <div className="text-center">
              <strong className="block font-serif text-5xl font-semibold leading-none text-brand-teal-900">
                {clinic.clinicRating.toFixed(1)}
              </strong>
              <StarRating rating={Math.round(clinic.clinicRating)} />
              <p className="mt-1 text-sm text-brand-muted">
                {clinic.clinicReviewCount} {clinic.clinicReviewCount === 1 ? "review" : "reviews"}
              </p>
            </div>
          </section>

          {loading ? (
            <div className="mt-8 flex min-h-[300px] items-center justify-center">
              <div className="h-10 w-10 animate-spin rounded-full border-4 border-brand-line border-t-brand-teal-700" />
            </div>
          ) : error && !isNotYetVerified ? (
            <div className="mt-8 flex min-h-[300px] flex-col items-center justify-center gap-2 text-center">
              <p className="font-serif text-2xl font-semibold text-brand-teal-900">
                Couldn&apos;t load reviews
              </p>
              <p className="max-w-md text-sm text-brand-muted">{error.message}</p>
            </div>
          ) : (
            <>
              <div className="mt-6 space-y-3">
                {reviews.map((review) => (
                  <ReviewCard key={review._id} review={review} />
                ))}

                {reviews.length === 0 && (
                  <div className="rounded-2xl border border-dashed border-brand-line px-6 py-16 text-center">
                    <p className="font-serif text-2xl font-semibold text-brand-teal-900">
                      No reviews yet
                    </p>
                    <p className="mt-2 text-sm text-brand-muted">
                      Reviews from patients will appear here after their treatment is complete.
                    </p>
                  </div>
                )}
              </div>

              <Pagination
                currentPage={currentPage}
                totalPages={totalPages}
                basePath="/dashboard/clinic/reviews"
                ariaLabel="Reviews pagination"
              />
            </>
          )}
        </section>
      </div>
    </main>
  );
}
