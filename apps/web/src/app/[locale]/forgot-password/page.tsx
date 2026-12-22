import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ForgotPasswordScreen } from "@/components/forgot-password-screen";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "auth.forgotPassword" });
  return { title: `${t("title")} | MediBridge`, robots: { index: false } };
}

export default function ForgotPasswordPage() {
  return <ForgotPasswordScreen />;
}
