import { Link } from "@/i18n/navigation";

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2 font-serif text-[19px] font-semibold text-brand-teal-900 sm:gap-2.5 sm:text-[25px]">
      <span className="flex h-7 w-7 items-center justify-center rounded-[9px] bg-brand-teal-700 sm:h-[32.5px] sm:w-[32.5px]">
        <svg viewBox="0 0 24 24" fill="none" className="h-[17.5px] w-[17.5px]">
          <path d="M12 3v18M3 12h18" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
        </svg>
      </span>
      MediBridge
    </Link>
  );
}
