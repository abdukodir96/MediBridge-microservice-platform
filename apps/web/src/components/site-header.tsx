"use client";

import Image from "next/image";
import { Link, usePathname } from "@/i18n/navigation";
import { Link as PlainLink } from "@/lib/plain-navigation";
import { Logo } from "@/components/logo";
import { MobileMenu } from "@/components/mobile-menu";
import { NavAuthLinks, useMemberType } from "@/components/nav-auth-links";
import { useChromeHidden } from "@/components/chrome-visibility";
import { useProfileImage } from "@/components/use-profile-image";

const navLinks = [
  { href: "/clinics", label: "Find Clinics" },
  { href: "#", label: "Procedures" },
  { href: "#", label: "How It Works" },
  { href: "/clinics/new", label: "For Clinics" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const active =
    pathname === "/clinics/new"
      ? "For Clinics"
      : pathname.startsWith("/clinics")
        ? "Find Clinics"
        : undefined;
  const hidden = useChromeHidden();
  const memberType = useMemberType();
  const memberImage = useProfileImage();
  const isAuthenticated = memberType === "PATIENT" || memberType === "CLINIC";
  const dashboardHref =
    memberType === "CLINIC" ? "/dashboard/clinic" : "/dashboard/patient";

  if (hidden) return null;

  return (
    <header className="relative z-40 flex items-center justify-between border-b border-brand-line bg-background px-4 py-4 shadow-[0_8px_16px_-12px_rgba(13,59,59,0.2)] sm:px-10">
      <Logo />
      <nav className="hidden items-center gap-17.5 text-[22.5px] font-medium text-brand-muted lg:flex">
        {navLinks.map((link) => (
          <Link
            key={link.label}
            href={link.href}
            className={
              active === link.label
                ? "font-semibold text-brand-teal-700"
                : "hover:text-brand-teal-700"
            }
          >
            {link.label}
          </Link>
        ))}
        <NavAuthLinks />
      </nav>
      <div className="flex shrink-0 items-center gap-3 sm:gap-6.25">
        <span className="hidden items-center gap-[7.5px] text-[17.5px] font-medium text-brand-muted sm:flex">
          🌐 EN
        </span>
        {isAuthenticated ? (
          <PlainLink
            href={dashboardHref}
            aria-label={memberType === "CLINIC" ? "Open My Clinic" : "Open My Page"}
            className="rounded-full transition duration-200 hover:-translate-y-0.5 hover:shadow-md"
          >
            <Image
              src={memberImage}
              alt={memberType === "CLINIC" ? "Clinic profile" : "User profile"}
              width={46}
              height={46}
              className="h-[46px] w-[46px] rounded-full border-2 border-white object-cover shadow-sm"
            />
          </PlainLink>
        ) : (
          // An admin has no page here, only the menu below lg
          <div className={`items-center gap-3 sm:gap-6.25 ${memberType === "ADMIN" ? "hidden lg:flex" : "flex"}`}>
            {/* A phone has no room for both beside the menu button, and a very
                narrow one for neither: the menu has them too */}
            <Link
              href="/login"
              className="hidden whitespace-nowrap text-[17.5px]/[25px] font-semibold text-brand-teal-700 sm:block"
            >
              Log in
            </Link>
            <Link
              href="/signup"
              className="whitespace-nowrap rounded-[11px] bg-brand-teal-700 px-3 py-2.5 text-sm max-[349px]:hidden sm:px-6.25 sm:py-[12.5px] sm:text-[17.5px] font-semibold text-white hover:bg-brand-teal-900"
            >
              Get started
            </Link>
          </div>
        )}
        <MobileMenu memberType={memberType} />
      </div>
    </header>
  );
}
