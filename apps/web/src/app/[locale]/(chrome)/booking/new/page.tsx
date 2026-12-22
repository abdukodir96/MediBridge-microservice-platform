import { Suspense } from "react";
import { BookingFlow } from "@/components/booking-flow";
import { VerifyEmailBanner } from "@/components/verify-email-banner";

export default function NewBookingPage() {
  return (
    <>
      <VerifyEmailBanner />
      <Suspense fallback={<div className="min-h-screen bg-brand-cream" />}>
        <BookingFlow />
      </Suspense>
    </>
  );
}
