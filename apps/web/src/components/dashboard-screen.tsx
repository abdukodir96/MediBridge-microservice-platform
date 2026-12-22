"use client";

import Image from "next/image";
import { Suspense, useState } from "react";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Link, useRouter } from "@/lib/plain-navigation";
import Swal from "sweetalert2";
import { useMutation, useQuery } from "@apollo/client/react";
import { FilesDialog } from "@/components/files-dialog";
import { useProfileImage } from "@/components/use-profile-image";
import { useMemberNick } from "@/components/use-member-nick";
import { GET_MY_BOOKINGS, type BookingStatus, type MyBooking } from "@/lib/graphql/bookings";
import { REMOVED_PROCEDURE } from "@/lib/bookings/labels";
import { deletePrivateFile } from "@/lib/files";
import { formatMoney, formatTotals } from "@/lib/money";
import {
  CANCEL_BOOKING,
  CONFIRM_BOOKING,
  GET_CLINIC_BOOKINGS,
  type ClinicBooking,
  type MemberCountry,
} from "@/lib/graphql/clinic-bookings";
import type { MemberLang } from "@/lib/graphql/clinics";
import { CONFIRM_COMPLETION } from "@/lib/graphql/payment";
import { CREATE_REVIEW } from "@/lib/graphql/reviews";
import { getMyMemberId } from "@/lib/chat/socket";
import { chatRequest } from "@/lib/chat/request";
import { useClinic, useOptionalClinic } from "@/context/clinic-context";
import { computeClinicStats, computePatientStats } from "@/lib/bookings/stats";

export type DashboardRole = "patient" | "clinic";

export type SidebarItem = {
  icon: string;
  label: string;
  href: string;
};

export const patientNavigation: SidebarItem[] = [
  { icon: "👤", label: "My Page", href: "/dashboard/patient" },
  { icon: "⌕", label: "Find clinics", href: "/clinics" },
  { icon: "💬", label: "Messages", href: "/dashboard/messages" },
];

export const clinicNavigation: SidebarItem[] = [
  { icon: "🏥", label: "My Clinic", href: "/dashboard/clinic" },
  { icon: "📥", label: "Booking requests", href: "/dashboard/clinic/booking-requests" },
  { icon: "🩺", label: "Procedures", href: "/dashboard/clinic/procedures" },
  { icon: "☆", label: "Reviews", href: "/dashboard/clinic/reviews" },
  { icon: "💬", label: "Messages", href: "/dashboard/clinic/messages" },
];

type DashboardStat = {
  label: string;
  value: string;
  detail: string;
  accent?: boolean;
};

const statusLabels: Record<BookingStatus, string> = {
  REQUESTED: "Requested",
  CONFIRMED: "Confirmed",
  PAID: "Paid · Escrow held",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

const statusTones: Record<BookingStatus, string> = {
  REQUESTED: "bg-amber-100 text-amber-700",
  CONFIRMED: "bg-brand-teal-100 text-brand-teal-700",
  PAID: "bg-emerald-100 text-emerald-700",
  COMPLETED: "bg-stone-100 text-stone-600",
  CANCELLED: "bg-red-50 text-red-600",
};

function formatBookingDate(value: string) {
  return new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

const countryFlags: Record<MemberCountry, string> = {
  CHINA: "🇨🇳",
  JAPAN: "🇯🇵",
  USA: "🇺🇸",
  VIETNAM: "🇻🇳",
  THAILAND: "🇹🇭",
  OTHER: "",
};

const langLabels: Record<MemberLang, string> = {
  EN: "English",
  ZH: "中文",
  JA: "日本語",
  KO: "한국어",
};

function initialsFor(nick: string) {
  const parts = nick.trim().split(/\s+/);
  const initials = parts.length > 1 ? parts[0][0] + parts[1][0] : nick.slice(0, 2);
  return initials.toUpperCase();
}

function BookingSubmittedBanner() {
  const searchParams = useSearchParams();
  const justSubmitted = searchParams.get("submitted") === "true";

  if (!justSubmitted) return null;

  return (
    <div className="mb-6 rounded-xl border border-teal-100 bg-teal-50 p-4 text-sm text-teal-900">
      ✓ Your booking request was submitted. The clinic will review it and confirm shortly.
    </div>
  );
}

export function DashboardScreen({ role }: { role: DashboardRole }) {
  const isPatient = role === "patient";
  const navigation = isPatient ? patientNavigation : clinicNavigation;
  const profileImage = useProfileImage();
  const nick = useMemberNick();
  const clinic = useOptionalClinic()?.clinic;

  return (
    <main className="flex-1 bg-white py-4 lg:py-5">
      <div className="grid grid-cols-1 min-h-[650px] w-full overflow-hidden border border-brand-line bg-white lg:grid-cols-[310px_minmax(0,1fr)]">
        <DashboardSidebar
          role={role}
          navigation={navigation}
          profileImage={profileImage}
          activeLabel={isPatient ? "My Page" : "My Clinic"}
        />

        <section className="min-w-0 px-5 py-7 sm:px-8 lg:px-10 lg:py-9">
          {isPatient && (
            <Suspense fallback={null}>
              <BookingSubmittedBanner />
            </Suspense>
          )}

          <header className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h1 className="font-serif text-[30px] font-semibold leading-tight text-brand-teal-900 sm:text-[36px]">
                {isPatient ? `Welcome back${nick ? `, ${nick}` : ""} 👋` : "Clinic overview"}
              </h1>
              <p className="mt-1.5 text-sm text-brand-muted sm:text-base">
                {isPatient
                  ? "Here’s what’s happening with your treatment journey."
                  : clinic && `${clinic.clinicName} · ${clinic.clinicAddress}`}
              </p>
            </div>
            <Link
              href={isPatient ? "/clinics" : "/dashboard/clinic/procedures/new"}
              className="inline-flex min-h-11 items-center justify-center self-start rounded-xl bg-brand-teal-700 px-5 text-sm font-bold text-white transition duration-200 hover:-translate-y-0.5 hover:bg-brand-teal-900 hover:shadow-lg"
            >
              {isPatient ? "+ Find a clinic" : "+ Add procedure"}
            </Link>
          </header>

          {isPatient ? <PatientStatCards /> : <ClinicStatCards />}

          {isPatient ? <PatientBookings /> : <ClinicRequests />}
        </section>
      </div>
    </main>
  );
}

function StatCardsGrid({ stats }: { stats: DashboardStat[] }) {
  return (
    <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {stats.map((stat) => (
        <article
          key={stat.label}
          className="min-h-[150px] rounded-xl border border-brand-line bg-white p-5 transition hover:-translate-y-0.5 hover:shadow-md"
        >
          <p className="text-sm font-medium text-brand-muted">{stat.label}</p>
          <strong className="mt-3 block font-serif text-[30px] font-semibold leading-none text-brand-teal-900">
            {stat.value}
          </strong>
          <p
            className={`mt-3 text-xs uppercase leading-5 ${
              stat.accent ? "text-amber-600" : "text-brand-muted"
            }`}
          >
            {stat.detail}
          </p>
        </article>
      ))}
    </div>
  );
}

// Counted from a single, unfiltered, capped fetch (limit: 50 — the backend's
// @Max(50) DoS guard on BookingsInquiry) rather than a real aggregation. Fine
// at demo scale; a member with more than 50 bookings would need a backend
// $count/$sum query instead.
function PatientStatCards() {
  const { data } = useQuery(GET_MY_BOOKINGS, {
    variables: { input: { limit: 50 } },
  });
  const bookings = data?.getMyBookings.list ?? [];
  const stats = computePatientStats(bookings);

  return (
    <StatCardsGrid
      stats={[
        { label: "Active bookings", value: String(stats.active), detail: "Requested + confirmed + paid" },
        { label: "In escrow", value: formatTotals(stats.inEscrow), detail: "Protected treatment funds" },
        { label: "Completed", value: String(stats.completed), detail: "Treatment completed" },
        { label: "Cancelled", value: String(stats.cancelled), detail: "No cancellations" },
      ]}
    />
  );
}

function ClinicStatCards() {
  const { clinic } = useClinic();
  const { data } = useQuery(GET_CLINIC_BOOKINGS, {
    variables: { input: { limit: 50 } },
  });
  const bookings = data?.getClinicBookings.list ?? [];
  const stats = computeClinicStats(bookings);

  return (
    <StatCardsGrid
      stats={[
        {
          label: "New requests",
          value: String(stats.newRequests),
          detail: "Needs your reply",
          accent: stats.newRequests > 0,
        },
        { label: "Active bookings", value: String(stats.activeBookings), detail: "Confirmed + paid" },
        { label: "Earnings (escrow)", value: formatTotals(stats.earnings), detail: "Paid + completed" },
        {
          label: "Rating",
          value: clinic.clinicRating.toFixed(1),
          detail: `${clinic.clinicReviewCount} patient reviews`,
        },
      ]}
    />
  );
}

export function DashboardSidebar({
  role,
  navigation,
  profileImage,
  activeLabel,
  identityActive = false,
  identityName,
}: {
  role: DashboardRole;
  navigation: SidebarItem[];
  profileImage: string;
  activeLabel: string;
  identityActive?: boolean;
  // Clinic name, for screens that already have it. Falls back to the clinic
  // dashboard layout's context.
  identityName?: string;
}) {
  const isPatient = role === "patient";
  const nick = useMemberNick();
  const contextClinic = useOptionalClinic()?.clinic;
  const clinicIdentityName = (identityName ?? contextClinic?.clinicName ?? "").replace(/\s+Clinic$/i, "");
  const displayName = (isPatient ? nick : clinicIdentityName) || "My profile";

  return (
    <aside className="flex border-b border-brand-line bg-[#fdfcf9] lg:min-h-full lg:flex-col lg:border-b-0 lg:border-r">
      <nav className="flex min-w-0 flex-1 gap-2 overflow-x-auto p-4 lg:block lg:space-y-2 lg:p-5">
        {navigation.map((item) => (
          <Link
            key={item.label}
            href={item.href}
            className={`flex min-h-12 shrink-0 items-center gap-3 rounded-xl px-4 text-base font-semibold transition ${
              item.label === activeLabel
                ? "bg-brand-teal-100 text-brand-teal-700"
                : "text-brand-muted hover:bg-brand-cream hover:text-brand-teal-900"
            }`}
          >
            <span className={item.label === "Find clinics" ? "text-4xl" : "text-xl"} aria-hidden="true">
              {item.icon}
            </span>
            {item.label}
          </Link>
        ))}
      </nav>

      <div className="hidden border-t border-brand-line p-5 lg:block">
        <Link
          href={isPatient ? "/dashboard/profile" : "/dashboard/clinic/profile"}
          className={`flex items-center gap-3 rounded-xl p-2 transition hover:bg-brand-teal-100 ${
            identityActive ? "bg-brand-teal-100" : ""
          }`}
        >
          <Image
            src={profileImage}
            alt={displayName}
            width={44}
            height={44}
            className="h-11 w-11 rounded-full border border-brand-line object-cover"
          />
          <div>
            <p className="text-sm font-bold text-brand-ink">
              {displayName}
            </p>
            <p className="mt-0.5 text-xs text-brand-muted">
              {isPatient ? "Patient" : "Clinic"}
            </p>
          </div>
        </Link>
      </div>
    </aside>
  );
}

function PatientBookings() {
  const router = useRouter();
  const { data, loading, error } = useQuery(GET_MY_BOOKINGS, {
    variables: { input: { limit: 50 } },
  });
  const [confirmCompletion, { loading: confirming }] = useMutation(CONFIRM_COMPLETION);
  const [createReview, { loading: submittingReview }] = useMutation(CREATE_REVIEW);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [openingChatFor, setOpeningChatFor] = useState<string | null>(null);
  const tDialog = useTranslations("files.dialog");
  const [documentsOfId, setDocumentsOfId] = useState<string | null>(null);
  // Session-local: bookings we know are "done" reviewing (submitted just now,
  // or the backend told us on attempt that one already exists) — there's no
  // getMyReviews query to check this ahead of time, so we only learn it by
  // trying, per the deliberate UX trade-off (soft message, not a red error).
  const [reviewedIds, setReviewedIds] = useState<Set<string>>(new Set());

  const bookings = data?.getMyBookings.list ?? [];
  const documentsOf = bookings.find((booking) => booking._id === documentsOfId);

  const handleMessageClinic = async (booking: MyBooking) => {
    setOpeningChatFor(booking._id);
    const res = await chatRequest("openRoom", {
      patientId: getMyMemberId(),
      clinicOwnerId: booking.clinic.clinicOwnerId,
      bookingId: booking._id,
    });
    setOpeningChatFor(null);
    if (res.status === "roomOpened" && res.roomId) {
      router.push(`/dashboard/messages?room=${res.roomId}`);
      return;
    }
    await Swal.fire({
      icon: "error",
      title: "Couldn't open chat",
      text: res.message ?? "Please try again.",
      confirmButtonColor: "#125453",
    });
  };

  const handleSubmitReview = async (bookingId: string, rating: number, text: string) => {
    try {
      await createReview({
        variables: {
          input: { reviewBookingId: bookingId, reviewRating: rating, reviewText: text || undefined },
        },
      });
      setReviewedIds((current) => new Set(current).add(bookingId));
      setReviewingId(null);
      await Swal.fire({
        icon: "success",
        title: "Thanks for your review!",
        confirmButtonColor: "#125453",
        timer: 1600,
        showConfirmButton: false,
      });
    } catch (err) {
      const message = (err as Error).message;
      if (message.includes("already been reviewed")) {
        setReviewedIds((current) => new Set(current).add(bookingId));
        setReviewingId(null);
        await Swal.fire({
          icon: "info",
          title: "You've already reviewed this booking",
          confirmButtonColor: "#125453",
        });
        return;
      }
      await Swal.fire({
        icon: "error",
        title: "Couldn't submit review",
        text: message,
        confirmButtonColor: "#125453",
      });
    }
  };

  const handleConfirmCompletion = async (bookingId: string) => {
    const result = await Swal.fire({
      icon: "question",
      title: "Confirm treatment is complete?",
      text: "This releases the escrowed payment to the clinic.",
      showCancelButton: true,
      confirmButtonColor: "#125453",
      cancelButtonColor: "#64748b",
      confirmButtonText: "Confirm & release",
    });
    if (!result.isConfirmed) return;

    try {
      await confirmCompletion({ variables: { bookingId } });
      await Swal.fire({
        icon: "success",
        title: "Payment released",
        text: "The clinic has been paid. Thank you!",
        confirmButtonColor: "#125453",
        timer: 1800,
        showConfirmButton: false,
      });
    } catch (err) {
      await Swal.fire({
        icon: "error",
        title: "Couldn't release payment",
        text: (err as Error).message,
        confirmButtonColor: "#125453",
      });
    }
  };

  return (
    <section className="mt-9" id="bookings">
      <div className="mb-4">
        <h2 className="text-lg font-bold text-brand-ink">Upcoming bookings</h2>
      </div>

      {loading ? (
        <div className="flex min-h-[150px] items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-line border-t-brand-teal-700" />
        </div>
      ) : error ? (
        <p className="rounded-xl border border-dashed border-brand-line px-5 py-6 text-center text-sm text-brand-muted">
          Couldn&apos;t load your bookings — {error.message}
        </p>
      ) : bookings.length === 0 ? (
        <div className="rounded-xl border border-dashed border-brand-line px-5 py-10 text-center text-sm text-brand-muted">
          No bookings yet. Find a clinic to get started.
        </div>
      ) : (
        <div className="space-y-3 lg:max-h-[340px] lg:overflow-y-auto lg:overscroll-contain lg:pr-2 lg:[scrollbar-gutter:stable]">
          {bookings.map((booking) => (
            <article
              key={booking._id}
              className="flex flex-col gap-4 rounded-xl border border-brand-line p-4 transition hover:border-brand-teal-500 hover:shadow-md"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-center gap-4">
                  <span className="h-14 w-14 shrink-0 rounded-xl bg-linear-to-br from-brand-teal-500 to-brand-teal-900" />
                  <div className="min-w-0">
                    <p className="font-bold text-brand-ink">{booking.clinic.clinicName}</p>
                    <p className="mt-1 truncate text-sm text-brand-muted">
                      {booking.procedure?.procedureName ?? REMOVED_PROCEDURE} ·{" "}
                      {booking.bookingStatus === "REQUESTED"
                        ? `prefers ${formatBookingDate(booking.bookingPreferredDate)}`
                        : formatBookingDate(booking.bookingConfirmedDate ?? booking.bookingPreferredDate)}
                    </p>
                    {booking.documents.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setDocumentsOfId(booking._id)}
                        className="-mb-2 -mt-1 block cursor-pointer py-2 text-xs font-bold text-brand-teal-700 hover:underline"
                      >
                        📎 Documents ({booking.documents.length})
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-x-4 sm:block sm:text-right">
                  <span
                    className={`inline-flex rounded-full px-3 py-1.5 text-xs font-bold uppercase ${statusTones[booking.bookingStatus]}`}
                  >
                    {statusLabels[booking.bookingStatus]}
                  </span>
                  {booking.bookingAmount != null && (
                    <p className="mt-2 font-bold text-brand-teal-900">{formatMoney(booking.bookingAmount, booking.bookingCurrency)}</p>
                  )}
                  <button
                    type="button"
                    disabled={openingChatFor === booking._id}
                    onClick={() => handleMessageClinic(booking)}
                    className="mt-2 inline-flex min-h-9 cursor-pointer items-center rounded-lg border border-brand-line px-4 text-xs font-bold text-brand-teal-900 transition hover:border-brand-teal-500 hover:bg-brand-cream disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    💬 {openingChatFor === booking._id ? "Opening..." : "Message clinic"}
                  </button>
                  {booking.bookingStatus === "CONFIRMED" && (
                    <Link
                      href={`/dashboard/patient/bookings/${booking._id}/pay`}
                      className="mt-2 inline-flex min-h-9 items-center rounded-lg bg-brand-teal-700 px-4 text-xs font-bold text-white transition hover:bg-brand-teal-900"
                    >
                      Pay now →
                    </Link>
                  )}
                  {booking.bookingStatus === "COMPLETED" && (
                    <div className="mt-2 flex flex-wrap justify-end gap-2">
                      <button
                        type="button"
                        disabled={confirming}
                        onClick={() => handleConfirmCompletion(booking._id)}
                        className="inline-flex min-h-9 cursor-pointer items-center rounded-lg bg-brand-gold px-4 text-xs font-bold text-brand-teal-900 transition hover:-translate-y-0.5 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        ✓ Confirm & release payment
                      </button>
                      {!reviewedIds.has(booking._id) && (
                        <button
                          type="button"
                          onClick={() => setReviewingId((current) => (current === booking._id ? null : booking._id))}
                          className="inline-flex min-h-9 cursor-pointer items-center rounded-lg border border-brand-line px-4 text-xs font-bold text-brand-teal-900 transition hover:border-brand-teal-500 hover:bg-brand-cream"
                        >
                          ★ Leave a review
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {reviewingId === booking._id && (
                <ReviewForm
                  submitting={submittingReview}
                  onCancel={() => setReviewingId(null)}
                  onSubmit={(rating, text) => handleSubmitReview(booking._id, rating, text)}
                />
              )}
            </article>
          ))}
        </div>
      )}

      {documentsOf && (
        <FilesDialog
          title={tDialog("mineTitle")}
          text={tDialog("mineText", { clinic: documentsOf.clinic.clinicName })}
          files={documentsOf.documents}
          onRemove={deletePrivateFile}
          onClose={() => setDocumentsOfId(null)}
        />
      )}
    </section>
  );
}

function ReviewForm({
  submitting,
  onCancel,
  onSubmit,
}: {
  submitting: boolean;
  onCancel: () => void;
  onSubmit: (rating: number, text: string) => void;
}) {
  const [rating, setRating] = useState(5);
  const [text, setText] = useState("");

  return (
    <div className="rounded-xl border border-brand-line bg-brand-cream/40 p-4">
      <p className="mb-2 text-sm font-semibold text-brand-muted">Your rating</p>
      <div className="flex gap-1" role="radiogroup" aria-label="Rating">
        {Array.from({ length: 5 }, (_, index) => {
          const value = index + 1;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={rating === value}
              onClick={() => setRating(value)}
              className={`cursor-pointer text-2xl leading-none max-sm:p-1.5 ${value <= rating ? "text-brand-gold" : "text-brand-line"}`}
            >
              ★
            </button>
          );
        })}
      </div>

      <textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder="Share your experience (optional)"
        rows={3}
        className="mt-3 w-full rounded-xl border border-brand-line bg-white px-4 py-3 text-sm text-brand-ink outline-none transition placeholder:text-brand-muted/65 focus:border-brand-teal-500 focus:ring-2 focus:ring-brand-teal-100"
      />

      <div className="mt-3 flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-9 cursor-pointer rounded-lg border border-brand-line px-4 text-xs font-semibold text-brand-muted transition hover:bg-white"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={submitting}
          onClick={() => onSubmit(rating, text.trim())}
          className="min-h-9 cursor-pointer rounded-lg bg-brand-teal-700 px-4 text-xs font-bold text-white transition hover:bg-brand-teal-900 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? "Submitting..." : "Submit review"}
        </button>
      </div>
    </div>
  );
}

function ClinicRequests() {
  // Only REQUESTED bookings — this is a preview widget on the Overview page,
  // not the full booking-management surface (that's
  // /dashboard/clinic/booking-requests, which already exists and shows every
  // status with its own filters).
  //
  // Fetched unfiltered (same query+variables as ClinicStatCards, so Apollo
  // shares the cache entry) and filtered to REQUESTED client-side — a
  // server-side `status: "REQUESTED"` filter would leave a just-accepted
  // booking stuck in this list, since Apollo updates the booking entity's
  // status in the cache in place but doesn't re-run the server-side filter
  // that produced this list's ID array.
  const { data, loading } = useQuery(GET_CLINIC_BOOKINGS, {
    variables: { input: { limit: 50 } },
  });
  const [confirmBooking, { loading: confirming }] = useMutation(CONFIRM_BOOKING);
  const [cancelBooking, { loading: cancelling }] = useMutation(CANCEL_BOOKING);
  const busy = confirming || cancelling;

  // Overview is a preview, not the management surface — cap at 3 with a
  // "View all" link to the full page (which already lists every status).
  const requests = (data?.getClinicBookings.list ?? [])
    .filter((booking) => booking.bookingStatus === "REQUESTED")
    .slice(0, 3);

  const handleConfirm = async (booking: ClinicBooking) => {
    const result = await Swal.fire({
      icon: "question",
      title: "Accept this booking?",
      text: `${formatMoney(booking.procedure?.procedurePriceMin ?? 0, booking.procedure?.procedureCurrency)} will be locked as the confirmed procedure price.`,
      showCancelButton: true,
      confirmButtonColor: "#125453",
      cancelButtonColor: "#64748b",
      confirmButtonText: "Confirm",
    });
    if (!result.isConfirmed) return;

    try {
      await confirmBooking({ variables: { bookingId: booking._id } });
      await Swal.fire({
        icon: "success",
        title: "Booking updated",
        text: `${booking.patient.memberNick}'s booking is now confirmed.`,
        confirmButtonColor: "#125453",
        timer: 1500,
        showConfirmButton: false,
      });
    } catch (err) {
      await Swal.fire({
        icon: "error",
        title: "Couldn't confirm booking",
        text: (err as Error).message,
        confirmButtonColor: "#125453",
      });
    }
  };

  const handleDecline = async (booking: ClinicBooking) => {
    const result = await Swal.fire({
      icon: "warning",
      title: "Decline this request?",
      text: "The patient will be notified that the clinic declined the request.",
      showCancelButton: true,
      confirmButtonColor: "#125453",
      cancelButtonColor: "#64748b",
      confirmButtonText: "Confirm",
    });
    if (!result.isConfirmed) return;

    try {
      await cancelBooking({ variables: { bookingId: booking._id } });
      await Swal.fire({
        icon: "success",
        title: "Booking updated",
        text: `${booking.patient.memberNick}'s booking is now cancelled.`,
        confirmButtonColor: "#125453",
        timer: 1500,
        showConfirmButton: false,
      });
    } catch (err) {
      await Swal.fire({
        icon: "error",
        title: "Couldn't decline booking",
        text: (err as Error).message,
        confirmButtonColor: "#125453",
      });
    }
  };

  return (
    <section className="mt-9" id="requests">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-bold text-brand-ink">New booking requests</h2>
        <Link
          href="/dashboard/clinic/booking-requests"
          className="text-sm font-semibold text-brand-teal-700 hover:underline"
        >
          View all
        </Link>
      </div>

      {loading ? (
        <div className="flex min-h-[120px] items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-line border-t-brand-teal-700" />
        </div>
      ) : (
        <div className="space-y-3 lg:max-h-[360px] lg:overflow-y-auto lg:overscroll-contain lg:pr-2 lg:[scrollbar-gutter:stable]">
          {requests.map((request) => {
            const flag = request.patient.memberCountry
              ? countryFlags[request.patient.memberCountry]
              : "";
            const lang = langLabels[request.patient.memberLang];

            return (
              <article
                key={request._id}
                className="flex flex-col gap-4 rounded-xl border border-brand-line p-4 transition hover:border-brand-teal-500 hover:shadow-md xl:flex-row xl:items-center"
              >
                <div className="flex min-w-0 flex-1 items-center gap-4">
                  <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-linear-to-br from-brand-gold to-amber-700 text-xs font-bold text-white">
                    {initialsFor(request.patient.memberNick)}
                  </span>
                  <div className="min-w-0">
                    <p className="font-bold text-brand-ink">
                      🧑 Patient · {request.patient.memberNick} {flag}
                    </p>
                    <p className="mt-1 truncate text-sm text-brand-muted">
                      {request.procedure?.procedureName ?? REMOVED_PROCEDURE} · prefers{" "}
                      {formatBookingDate(request.bookingPreferredDate)}
                      {lang ? ` · ${lang}` : ""}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDecline(request)}
                    className="min-h-11 rounded-xl border border-brand-line px-5 text-sm font-semibold text-brand-muted transition hover:border-red-300 hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    Decline
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleConfirm(request)}
                    className="min-h-11 rounded-xl bg-brand-teal-700 px-5 text-sm font-bold text-white transition hover:bg-brand-teal-900 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    Accept &amp; confirm
                  </button>
                </div>
              </article>
            );
          })}

          {requests.length === 0 && (
            <div className="rounded-xl border border-dashed border-brand-line px-5 py-10 text-center text-sm text-brand-muted">
              All new booking requests have been reviewed.
            </div>
          )}
        </div>
      )}
    </section>
  );
}
