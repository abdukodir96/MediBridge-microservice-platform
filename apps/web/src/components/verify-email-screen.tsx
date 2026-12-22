"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useMutation } from "@apollo/client/react";
import { accountButton, accountLink, AccountPage, FormAlert, PageSpinner } from "@/components/account-page";
import { useMemberType } from "@/components/nav-auth-links";
import { Link } from "@/i18n/navigation";
import { VERIFY_EMAIL } from "@/lib/graphql/account";
import { accountErrorKey } from "@/lib/graphql/errors";
import { Link as PlainLink } from "@/lib/plain-navigation";
import { useLinkToken } from "@/lib/use-link-token";

// Confirms on a button press, not on opening the page: mail programs open
// links by themselves to check them, which would confirm an address its owner
// has never looked at, and use up the link.
export function VerifyEmailScreen() {
  const t = useTranslations("auth.verifyEmail");
  const tAuth = useTranslations("auth");
  const token = useLinkToken();
  const memberType = useMemberType();
  const [done, setDone] = useState(false);
  const [verifyEmail, { loading, error }] = useMutation(VERIFY_EMAIL, {
    // Otherwise the "please confirm" banner could still show from the cache
    update: (cache) => void cache.evict({ fieldName: "getMyProfile" }),
  });
  const errorKey = token === null ? "linkInvalid" : error && accountErrorKey(error);

  const confirm = async () => {
    if (!token) return;
    try {
      await verifyEmail({ variables: { input: { token } } });
      setDone(true);
    } catch {
      // shown below through the mutation's `error`
    }
  };

  const nextLink = memberType ? (
    <PlainLink href={memberType === "CLINIC" ? "/dashboard/clinic" : "/dashboard/patient"} className={accountButton}>
      {t("toAccount")}
    </PlainLink>
  ) : (
    <Link href="/login" className={accountButton}>{tAuth("login.submit")}</Link>
  );

  if (done) return <AccountPage title={t("doneTitle")} text={t("doneText")}>{nextLink}</AccountPage>;

  if (errorKey === "linkInvalid") {
    return (
      <AccountPage title={t("title")} text={t("invalidHint")}>
        <FormAlert>{tAuth("errors.linkInvalid")}</FormAlert>
        {nextLink}
      </AccountPage>
    );
  }

  return (
    <AccountPage title={t("title")} text={t("text")}>
      {token === undefined ? (
        <PageSpinner />
      ) : (
        <>
          {errorKey && <FormAlert>{tAuth(`errors.${errorKey}`)}</FormAlert>}
          <button type="button" onClick={() => void confirm()} disabled={loading} className={accountButton}>
            {loading ? t("confirming") : t("submit")}
          </button>
          <Link href="/" className={accountLink}>MediBridge</Link>
        </>
      )}
    </AccountPage>
  );
}
