"use client";

import { type FormEvent, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useMutation } from "@apollo/client/react";
import { accountButton, accountLink, AccountPage, FormAlert } from "@/components/account-page";
import { AuthField } from "@/components/auth-field";
import { Link } from "@/i18n/navigation";
import { REQUEST_PASSWORD_RESET } from "@/lib/graphql/account";
import { accountErrorKey } from "@/lib/graphql/errors";
import { memberLangFor } from "@/lib/member-lang";

export function ForgotPasswordScreen() {
  const t = useTranslations("auth.forgotPassword");
  const tAuth = useTranslations("auth");
  const locale = useLocale();
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [requestReset, { loading, error }] = useMutation(REQUEST_PASSWORD_RESET);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const memberEmail = email.trim();
    try {
      await requestReset({ variables: { input: { memberEmail, memberLang: memberLangFor(locale) } } });
      setSentTo(memberEmail);
    } catch {
      // shown below through the mutation's `error`
    }
  };

  if (sentTo) {
    return (
      <AccountPage title={t("sentTitle")} text={t("sentText", { email: sentTo })}>
        <p role="status" className="rounded-xl border border-brand-line bg-brand-cream p-4 text-sm leading-6 text-brand-muted">
          {t("sentHint")}
        </p>
        <Link href="/login" className={accountButton}>{tAuth("backToLogin")}</Link>
        <button type="button" onClick={() => setSentTo(null)} className={accountLink}>{t("again")}</button>
      </AccountPage>
    );
  }

  return (
    <AccountPage title={t("title")} text={t("text")}>
      <form onSubmit={submit} className="space-y-5">
        <AuthField label={tAuth("emailLabel")} value={email} onChange={setEmail} placeholder="you@example.com" autoComplete="email" type="email" />
        {error && <FormAlert>{tAuth(`errors.${accountErrorKey(error)}`)}</FormAlert>}
        <button disabled={loading} className={accountButton}>{loading ? t("sending") : t("submit")}</button>
      </form>
      <Link href="/login" className={accountLink}>{tAuth("backToLogin")}</Link>
    </AccountPage>
  );
}
