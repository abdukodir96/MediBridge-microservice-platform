"use client";

import { useTranslations } from "next-intl";
import Image from "next/image";
import { Link } from "@/i18n/navigation";

const benefits = [["🛡️", "escrow"], ["🌐", "chat"], ["✓", "verified"]] as const;

// The picture side of the login, signup and password pages
export function AuthHero({ className = "" }: { className?: string }) {
  const t = useTranslations("auth.hero");
  return (
    <section className={`relative flex min-h-[320px] flex-col overflow-hidden bg-linear-to-br from-brand-teal-700 to-brand-teal-900 px-7 py-8 text-white sm:px-11 sm:py-11 lg:px-16 lg:py-12 ${className}`}>
        <Image
          src="/doctor/female-auth-944ecd.png"
          alt=""
          fill
          priority
          sizes="(min-width: 1024px) 60vw, 100vw"
          className="scale-110 object-cover object-center blur-2xl"
          aria-hidden="true"
        />
        <Image
          src="/doctor/female-auth-944ecd.png"
          alt=""
          fill
          priority
          sizes="(min-width: 1024px) 60vw, 100vw"
          className="scale-90 object-cover object-center"
          style={{
            maskImage:
              "radial-gradient(ellipse at center, black 72%, transparent 100%)",
            WebkitMaskImage:
              "radial-gradient(ellipse at center, black 72%, transparent 100%)",
          }}
          aria-hidden="true"
        />
        <div className="pointer-events-none absolute inset-0 bg-linear-to-br from-brand-teal-900/90 via-brand-teal-700/78 to-brand-teal-900/65" />
        <div className="pointer-events-none absolute -bottom-48 -right-40 h-[500px] w-[500px] rounded-full bg-[radial-gradient(circle,rgba(201,162,75,.22),transparent_68%)]" />
      <Link href="/" className="relative z-10 flex items-center gap-2.5 font-serif text-[25px] font-semibold"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15"><svg viewBox="0 0 24 24" fill="none" className="h-4 w-4"><path d="M12 3v18M3 12h18" stroke="white" strokeWidth="3" strokeLinecap="round" /></svg></span>MediBridge</Link>
      <div className="relative z-10 mt-auto max-w-xl pt-20 lg:pb-2">
        <h1 className="max-w-[560px] font-serif [&:lang(ko)]:break-keep text-[36px] font-semibold leading-[1.16] tracking-[-.025em] sm:text-[44px] lg:text-[50px]">{t("title")}</h1>
        <p className="mt-5 max-w-md text-[15px] leading-6 text-brand-teal-100/80 sm:text-base">{t("subtitle")}</p>
        <ul className="mt-8 hidden space-y-3.5 sm:block">{benefits.map(([icon, key]) => <li key={key} className="flex items-center gap-3 text-sm font-semibold"><span className="flex h-[34px] w-[34px] items-center justify-center rounded-lg bg-white/10">{icon}</span>{t(key)}</li>)}</ul>
      </div>
    </section>
  );
}
