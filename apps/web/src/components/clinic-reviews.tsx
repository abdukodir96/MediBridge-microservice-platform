"use client";

import { useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import Swal from "sweetalert2";
import { useApolloClient, useMutation } from "@apollo/client/react";
import { ReviewCard } from "@/components/review-card";
import { getMyMemberId } from "@/lib/chat/socket";
import { useRouter } from "@/i18n/navigation";
import {
  DELETE_REVIEW,
  GET_REVIEWS_BY_CLINIC,
  REVIEWS_PER_PAGE,
  type ClinicReview,
} from "@/lib/graphql/reviews";

// The viewer only changes with a new login, which loads another page
const subscribe = () => () => {};
const getViewerId = () => getMyMemberId();
const getIsAdmin = () => localStorage.getItem("memberType") === "ADMIN";

// The real reviews of a clinic: written in My Page, only after a completed
// booking. The first page comes with the server-rendered page.
export function ClinicReviews({
  clinicId,
  initialReviews,
  initialTotal,
}: {
  clinicId: string;
  initialReviews: ClinicReview[];
  initialTotal: number;
}) {
  const t = useTranslations("clinicProfile");
  const router = useRouter();
  const apolloClient = useApolloClient();
  const [reviews, setReviews] = useState(initialReviews);
  const [total, setTotal] = useState(initialTotal);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [deleteReview, { loading: deleting }] = useMutation(DELETE_REVIEW);
  const viewerId = useSyncExternalStore(subscribe, getViewerId, () => null);
  const isAdmin = useSyncExternalStore(subscribe, getIsAdmin, () => false);

  const showMore = async () => {
    setLoading(true);
    setFailed(false);
    try {
      // A review written or deleted meanwhile shifts the pages: skip what is
      // already shown, and go on when a page holds nothing new
      for (let page = Math.floor(reviews.length / REVIEWS_PER_PAGE) + 1; ; page++) {
        const { data } = await apolloClient.query({
          query: GET_REVIEWS_BY_CLINIC,
          variables: { clinicId, input: { page, limit: REVIEWS_PER_PAGE } },
          fetchPolicy: "network-only",
        });
        const { list, total: newTotal } = data!.getReviewsByClinic;
        const added = list.filter((item) => !reviews.some((shown) => shown._id === item._id));
        if (added.length === 0 && page * REVIEWS_PER_PAGE < newTotal) continue;
        setReviews([...reviews, ...added]);
        // Nothing left to load: count what is shown, or the button would stay
        setTotal(added.length > 0 ? newTotal : reviews.length);
        break;
      }
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };

  const remove = async (review: ClinicReview) => {
    const result = await Swal.fire({
      icon: "warning",
      title: t("reviews.deleteTitle"),
      text: t("reviews.deleteText"),
      showCancelButton: true,
      confirmButtonText: t("reviews.delete"),
      cancelButtonText: t("reviews.cancel"),
      confirmButtonColor: "#c0574f",
      cancelButtonColor: "#64748b",
    });
    if (!result.isConfirmed) return;

    try {
      await deleteReview({ variables: { reviewId: review._id } });
      setReviews((current) => current.filter((item) => item._id !== review._id));
      setTotal((current) => current - 1);
      router.refresh(); // the rating at the top of the page
    } catch {
      await Swal.fire({
        icon: "error",
        title: t("reviews.deleteFailed"),
        confirmButtonColor: "#125453",
      });
    }
  };

  return (
    <section className="mt-12 border-t border-brand-line pt-10">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <h2 className="font-serif text-3xl font-semibold text-brand-teal-900">{t("reviewsTitle")}</h2>
        <strong className="text-lg text-brand-teal-700">{t("reviewsCount", { count: total })}</strong>
      </div>
      <p className="mb-6 text-sm leading-6 text-brand-muted">{t("reviews.note")}</p>

      {reviews.length === 0 && (
        <p className="rounded-2xl border border-dashed border-brand-line px-6 py-12 text-center font-serif text-xl font-semibold text-brand-teal-900">
          {t("reviews.empty")}
        </p>
      )}

      <div className="space-y-3">
        {reviews.map((review) => (
          <ReviewCard
            key={review._id}
            review={review}
            action={
              (isAdmin || review.reviewPatientId === viewerId) && (
                <div className="mt-2 text-right">
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => void remove(review)}
                    className="min-h-10 rounded-lg px-3 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-60"
                  >
                    {t("reviews.delete")}
                  </button>
                </div>
              )
            }
          />
        ))}
      </div>

      {failed && (
        <p role="alert" className="mt-4 text-center text-sm text-red-600">
          {t("reviews.loadFailed")}
        </p>
      )}
      {reviews.length < total && (
        <div className="mt-6 text-center">
          <button
            type="button"
            disabled={loading}
            onClick={() => void showMore()}
            className="min-h-12 rounded-xl border border-brand-line bg-white px-6 text-sm font-bold text-brand-teal-900 transition hover:border-brand-teal-500 hover:bg-brand-cream disabled:opacity-60"
          >
            {loading ? t("reviews.loading") : t("reviews.showMore")}
          </button>
        </div>
      )}
    </section>
  );
}
