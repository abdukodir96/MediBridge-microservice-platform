"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useLogOut, type MemberType } from "@/components/nav-auth-links";
import { Link, usePathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { Link as PlainLink } from "@/lib/plain-navigation";

// Same breakpoint as the header's desktop navigation (Tailwind's lg)
const DESKTOP = "(min-width: 64rem)";

const LANGUAGE_NAMES: Record<(typeof routing.locales)[number], string> = {
  en: "English",
  zh: "中文",
  ko: "한국어",
  ja: "日本語",
};

// Dashboard and admin pages, which have no language in their address
const MEMBER_LINKS = {
  PATIENT: [
    { href: "/dashboard/patient", label: "myPage" },
    { href: "/dashboard/profile", label: "editProfile" },
  ],
  CLINIC: [
    { href: "/dashboard/clinic", label: "myClinic" },
    { href: "/dashboard/clinic/profile", label: "editProfile" },
  ],
  ADMIN: [{ href: "/admin", label: "adminPanel" }],
} as const;

// The site navigation below the lg breakpoint, where the header has no room
// for it. "Procedures" and "How It Works" are left out until they have a page.
export function MobileMenu({ memberType }: { memberType: MemberType | null }) {
  const t = useTranslations("nav");
  const [open, setOpen] = useState(false);

  return (
    <div className="-mr-2 lg:hidden">
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t("open")}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="flex h-11 w-11 items-center justify-center rounded-xl text-brand-teal-900 transition hover:bg-brand-line"
      >
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-6 w-6">
          <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </button>
      {open && <MenuDialog memberType={memberType} onClose={() => setOpen(false)} />}
    </div>
  );
}

function MenuDialog({ memberType, onClose }: { memberType: MemberType | null; onClose: () => void }) {
  const t = useTranslations("nav");
  const locale = useLocale();
  const pathname = usePathname();
  const logOut = useLogOut();
  const ref = useRef<HTMLDialogElement>(null);
  const close = () => ref.current?.close();

  // Native dialog: keeps the keyboard inside, closes with Escape and gives the
  // focus back to the menu button
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    // A tablet turned sideways: the desktop navigation is back
    const desktop = window.matchMedia(DESKTOP);
    const closeOnDesktop = () => {
      if (desktop.matches) dialog?.close();
    };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  const isDashboard = pathname.startsWith("/dashboard");

  return (
    <dialog
      ref={ref}
      aria-label={t("title")}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
      className="site-menu fixed inset-y-0 left-auto right-0 m-0 h-dvh max-h-none w-80 max-w-[85vw] overflow-y-auto overscroll-contain rounded-l-2xl bg-white p-0 text-brand-ink shadow-2xl transition-transform duration-200 ease-out backdrop:bg-black/40 starting:translate-x-full motion-reduce:transition-none"
    >
      <div className="flex min-h-full flex-col px-5 pb-6 pt-4">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-xl font-semibold text-brand-teal-900">{t("title")}</h2>
          <button
            type="button"
            onClick={close}
            aria-label={t("close")}
            className="-mr-2 flex h-11 w-11 items-center justify-center rounded-xl text-lg text-brand-muted transition hover:bg-brand-cream"
          >
            ✕
          </button>
        </div>

        <nav aria-label={t("title")} className="mt-3 space-y-1">
          <Link
            href="/clinics"
            onClick={close}
            {...itemProps(pathname.startsWith("/clinics") && pathname !== "/clinics/new")}
          >
            {t("findClinics")}
          </Link>
          <Link href="/clinics/new" onClick={close} {...itemProps(pathname === "/clinics/new")}>
            {t("forClinics")}
          </Link>
          {memberType &&
            MEMBER_LINKS[memberType].map(({ href, label }) => (
              <PlainLink key={href} href={href} onClick={close} {...itemProps(pathname === href)}>
                {t(label)}
              </PlainLink>
            ))}
        </nav>

        {/* The dashboards exist in English only */}
        {!isDashboard && (
          <div className="mt-5 border-t border-brand-line pt-5">
            <h3 id="menu-language" className="px-3 text-sm font-semibold text-brand-muted">
              🌐 {t("language")}
            </h3>
            <ul aria-labelledby="menu-language" className="mt-2 grid grid-cols-2 gap-2">
              {routing.locales.map((item) => (
                <li key={item}>
                  {/* A full page load, because the root layout (<html lang>)
                      stays as it is on a client-side navigation. The prefix is
                      there for English too: it tells the proxy to change the
                      remembered language. */}
                  <a
                    href={`/${item}${pathname === "/" ? "" : pathname}${window.location.search}`}
                    lang={item}
                    hrefLang={item}
                    aria-current={item === locale ? "true" : undefined}
                    className={`flex min-h-11 items-center justify-center rounded-xl border px-3 text-base font-medium transition ${
                      item === locale
                        ? "border-brand-teal-700 bg-brand-teal-100 text-brand-teal-700"
                        : "border-brand-line text-brand-ink hover:bg-brand-cream"
                    }`}
                  >
                    {LANGUAGE_NAMES[item]}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-auto space-y-2 pt-6">
          {memberType ? (
            <button
              type="button"
              onClick={() => {
                close();
                void logOut();
              }}
              className="min-h-12 w-full rounded-xl border border-red-200 px-4 text-base font-semibold text-red-600 transition hover:bg-red-50"
            >
              {t("logOut")}
            </button>
          ) : (
            <>
              <Link
                href="/login"
                onClick={close}
                className="flex min-h-12 items-center justify-center rounded-xl border border-brand-teal-700 px-4 text-base font-semibold text-brand-teal-700 transition hover:bg-brand-cream"
              >
                {t("logIn")}
              </Link>
              <Link
                href="/signup"
                onClick={close}
                className="flex min-h-12 items-center justify-center rounded-xl bg-brand-teal-700 px-4 text-base font-semibold text-white transition hover:bg-brand-teal-900"
              >
                {t("signUp")}
              </Link>
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}

const itemProps = (active: boolean) => ({
  "aria-current": active ? ("page" as const) : undefined,
  className: `flex min-h-12 items-center rounded-xl px-3 text-lg font-medium transition ${
    active ? "bg-brand-teal-100 font-semibold text-brand-teal-700" : "text-brand-ink hover:bg-brand-cream"
  }`,
});
