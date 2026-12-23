import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

// Deliberately thin — <html>/<body>/Providers/fonts all live in the shared
// root layout (app/layout.tsx), which already reads the locale itself via
// getLocale(). This layout validates the URL's locale segment, enables static
// rendering for this subtree and gives it its own messages: the root layout is
// not rendered again on a client-side navigation, so coming here from the
// English-only dashboard would leave its English ones in place.
export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!routing.locales.includes(locale as (typeof routing.locales)[number])) {
    notFound();
  }

  setRequestLocale(locale);

  return (
    <NextIntlClientProvider locale={locale} messages={await getMessages()}>
      {children}
    </NextIntlClientProvider>
  );
}
