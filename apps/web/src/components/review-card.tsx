import type { ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { ClinicReview, MemberCountry } from "@/lib/graphql/reviews";

const countryFlags: Record<MemberCountry, string> = {
  CHINA: "🇨🇳",
  JAPAN: "🇯🇵",
  USA: "🇺🇸",
  VIETNAM: "🇻🇳",
  THAILAND: "🇹🇭",
  OTHER: "",
};

const avatarTones = [
  "from-brand-gold to-amber-700",
  "from-brand-teal-500 to-brand-teal-900",
  "from-amber-700 to-brand-gold",
  "from-brand-teal-700 to-brand-teal-900",
  "from-brand-gold to-brand-teal-700",
  "from-brand-teal-500 to-cyan-800",
];

function toneFor(id: string) {
  const hash = id.split("").reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return avatarTones[hash % avatarTones.length];
}

// The same day on the server and in every browser, so the server-rendered
// clinic page hydrates without a mismatch
function formatDate(value: string, locale: string) {
  return new Date(value).toLocaleDateString(locale === "en" ? "en-US" : locale, {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

// One review, on the public clinic page and in the clinic's dashboard
export function ReviewCard({ review, action }: { review: ClinicReview; action?: ReactNode }) {
  const locale = useLocale();
  const flag = review.patient.memberCountry ? countryFlags[review.patient.memberCountry] : "";

  return (
    <article className="rounded-2xl border border-brand-line bg-white p-4 transition duration-200 hover:border-brand-teal-500 hover:shadow-md sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-linear-to-br ${toneFor(review._id)} text-xs font-bold text-white`}
          >
            {review.patient.memberNick.slice(0, 2).toUpperCase()}
          </span>
          <div className="min-w-0">
            <h2 className="break-words text-sm font-bold text-brand-ink">
              {review.patient.memberNick} {flag}
            </h2>
            <p className="mt-0.5 text-xs text-brand-muted">{formatDate(review.createdAt, locale)}</p>
          </div>
        </div>
        <StarRating rating={review.reviewRating} compact />
      </div>

      {review.reviewText && (
        <p className="mt-3 whitespace-pre-line break-words text-sm leading-6 text-brand-ink">{review.reviewText}</p>
      )}
      {action}
    </article>
  );
}

export function StarRating({
  rating,
  compact = false,
}: {
  rating: number;
  compact?: boolean;
}) {
  const t = useTranslations("clinicProfile.reviews");

  return (
    <span
      role="img"
      aria-label={t("stars", { rating })}
      className={`inline-flex gap-0.5 ${compact ? "text-sm" : "mt-2 text-base"}`}
    >
      {Array.from({ length: 5 }, (_, index) => (
        <span
          key={index}
          className={index < rating ? "text-brand-gold" : "text-brand-line"}
          aria-hidden="true"
        >
          ★
        </span>
      ))}
    </span>
  );
}
