"use client";

import { type FormEvent, useState } from "react";
import { useTranslations } from "next-intl";
import { useMutation } from "@apollo/client/react";
import { accountButton, accountLink, AccountPage, FormAlert, PageSpinner } from "@/components/account-page";
import { AuthField } from "@/components/auth-field";
import { Link } from "@/i18n/navigation";
import { RESET_PASSWORD } from "@/lib/graphql/account";
import { accountErrorKey } from "@/lib/graphql/errors";
import { clearSession } from "@/lib/session";
import { useLinkToken } from "@/lib/use-link-token";

// Same limits as at signup
const PASSWORD_MIN = 6;
const PASSWORD_MAX = 30;

export function ResetPasswordScreen() {
  const t = useTranslations("auth.resetPassword");
  const tAuth = useTranslations("auth");
  const token = useLinkToken();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [mismatch, setMismatch] = useState(false);
  const [done, setDone] = useState(false);
  const [resetPassword, { loading, error, client }] = useMutation(RESET_PASSWORD);
  const errorKey = token === null ? "linkInvalid" : error && accountErrorKey(error);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return;
    setMismatch(password !== confirmPassword);
    if (password !== confirmPassword) return;
    try {
      await resetPassword({ variables: { input: { token, memberPassword: password } } });
      // A login still stored in this browser has just stopped working
      clearSession();
      await client.clearStore();
      setDone(true);
    } catch {
      // shown below through the mutation's `error`
    }
  };

  if (done) {
    return (
      <AccountPage title={t("doneTitle")} text={t("doneText")}>
        <Link href="/login" className={accountButton}>{tAuth("login.submit")}</Link>
      </AccountPage>
    );
  }

  if (errorKey === "linkInvalid") {
    return (
      <AccountPage title={t("title")} text="">
        <FormAlert>{tAuth("errors.linkInvalid")}</FormAlert>
        <Link href="/forgot-password" className={accountButton}>{t("newLink")}</Link>
        <Link href="/login" className={accountLink}>{tAuth("backToLogin")}</Link>
      </AccountPage>
    );
  }

  return (
    <AccountPage title={t("title")} text={t("text")}>
      {token === undefined ? (
        <PageSpinner />
      ) : (
        <form onSubmit={submit} className="space-y-5">
          <AuthField label={t("passwordLabel")} value={password} onChange={setPassword} placeholder="••••••••" autoComplete="new-password" type="password" minLength={PASSWORD_MIN} maxLength={PASSWORD_MAX} />
          <AuthField label={t("confirmLabel")} value={confirmPassword} onChange={setConfirmPassword} placeholder="••••••••" autoComplete="new-password" type="password" minLength={PASSWORD_MIN} maxLength={PASSWORD_MAX} />
          {(mismatch || errorKey) && (
            <FormAlert>{mismatch ? t("mismatch") : tAuth(`errors.${errorKey ?? "generic"}`)}</FormAlert>
          )}
          <button disabled={loading} className={accountButton}>{loading ? t("saving") : t("submit")}</button>
        </form>
      )}
    </AccountPage>
  );
}
