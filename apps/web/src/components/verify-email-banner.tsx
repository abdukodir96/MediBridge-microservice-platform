"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { useMutation, useQuery } from "@apollo/client/react";
import { useMemberType } from "@/components/nav-auth-links";
import { GET_EMAIL_STATUS, RESEND_VERIFICATION_EMAIL } from "@/lib/graphql/account";
import { accountErrorKey } from "@/lib/graphql/errors";

// Shown to a logged-in member who still has to confirm their email address
export function VerifyEmailBanner() {
  const t = useTranslations("auth.verifyBanner");
  const tAuth = useTranslations("auth");
  const memberType = useMemberType();
  const { data, refetch } = useQuery(GET_EMAIL_STATUS, {
    skip: !memberType,
    fetchPolicy: "cache-and-network",
  });
  const [resend, { data: sent, loading, error }] = useMutation(RESEND_VERIFICATION_EMAIL);
  const required = Boolean(memberType && data?.getMyProfile.emailConfirmationRequired);

  // The link opens in another tab: look again when the member comes back
  useEffect(() => {
    if (!required) return;
    const check = () => void refetch().catch(() => {});
    window.addEventListener("focus", check);
    return () => window.removeEventListener("focus", check);
  }, [required, refetch]);

  if (!required || !data) return null;

  return (
    <div role="status" className="border-b border-amber-200 bg-amber-50 px-6 py-3 text-center text-sm text-amber-900 sm:px-10">
      <span className="break-words">✉️ {t("text", { email: data.getMyProfile.memberEmail })}</span>{" "}
      {sent && !error ? (
        <strong>{t("sent")}</strong>
      ) : (
        <button type="button" onClick={() => void resend().catch(() => {})} disabled={loading} className="font-bold text-brand-teal-700 underline disabled:opacity-60">
          {loading ? t("sending") : t("resend")}
        </button>
      )}
      {error && <span role="alert" className="mt-1 block text-red-700">{tAuth(`errors.${accountErrorKey(error)}`)}</span>}
    </div>
  );
}
