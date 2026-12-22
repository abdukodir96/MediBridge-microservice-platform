import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { VerifyEmailBanner } from "@/components/verify-email-banner";

export default function ChromeLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <>
      <SiteHeader />
      <VerifyEmailBanner />
      {children}
      <SiteFooter />
    </>
  );
}
