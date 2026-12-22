import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ClinicCreateScreen } from "@/components/clinic-create-screen";
import { VerifyEmailBanner } from "@/components/verify-email-banner";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "clinicCreate" });
  return { title: `${t("title")} | MediBridge`, description: t("subtitle") };
}

export default function NewClinicPage() {
  return (
    <>
      <VerifyEmailBanner />
      <ClinicCreateScreen />
    </>
  );
}
