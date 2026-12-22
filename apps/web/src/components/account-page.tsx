import type { ReactNode } from "react";
import { AuthHero } from "@/components/auth-hero";

// Frame of the password and email pages, laid out like the login page
export function AccountPage({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <main className="grid min-h-screen bg-white lg:grid-cols-[3fr_2fr]">
      <AuthHero />
      <section className="flex items-center justify-center px-6 py-10 sm:px-10 lg:px-12">
        <div className="w-full max-w-[510px]">
          <h2 className="font-serif text-[30px] font-semibold leading-tight text-brand-teal-900">{title}</h2>
          <p className="mt-2 break-words text-sm leading-6 text-brand-muted">{text}</p>
          <div className="mt-7 space-y-5">{children}</div>
        </div>
      </section>
    </main>
  );
}

export const accountButton =
  "flex min-h-[52px] w-full items-center justify-center rounded-xl bg-brand-teal-700 px-6 text-sm font-bold text-white transition hover:bg-brand-teal-900 disabled:cursor-not-allowed disabled:opacity-50";
export const accountLink = "block w-full text-center text-sm font-semibold text-brand-teal-700 hover:underline";

export function FormAlert({ children }: { children: ReactNode }) {
  return <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{children}</p>;
}

export function PageSpinner() {
  return (
    <div className="flex min-h-[120px] items-center justify-center">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-brand-line border-t-brand-teal-700" />
    </div>
  );
}
