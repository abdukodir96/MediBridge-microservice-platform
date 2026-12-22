import type { ReactNode } from "react";
import type { ClinicSpecialty, MemberLang } from "@/lib/graphql/clinics";

// Shared by the "create a clinic" page and the clinic profile settings
export const SPECIALTY_OPTIONS: ClinicSpecialty[] = [
  "PLASTIC_SURGERY",
  "DERMATOLOGY",
  "DENTAL",
  "OPHTHALMOLOGY",
  "HAIR_TRANSPLANT",
  "ORTHOPEDICS",
];

export const LANG_OPTIONS: MemberLang[] = ["EN", "ZH", "JA", "KO"];

export const inputClass =
  "min-h-12 w-full rounded-xl border border-brand-line bg-white px-4 text-sm text-brand-ink outline-none transition placeholder:text-brand-muted/65 focus:border-brand-teal-500 focus:ring-2 focus:ring-brand-teal-100";

export function MultiSelectPills<T extends string>({
  options,
  selected,
  onToggle,
  formatLabel,
  label,
}: {
  options: T[];
  selected: T[];
  onToggle: (item: T) => void;
  formatLabel: (item: T) => string;
  label: string;
}) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
      {options.map((item) => {
        const active = selected.includes(item);
        return (
          <button
            key={item}
            type="button"
            aria-pressed={active}
            onClick={() => onToggle(item)}
            className={`min-h-10 cursor-pointer rounded-full border px-4 text-sm font-semibold transition ${
              active
                ? "border-brand-teal-700 bg-brand-teal-100 text-brand-teal-700"
                : "border-brand-line text-brand-muted hover:border-brand-teal-500 hover:bg-brand-cream"
            }`}
          >
            {active && <span className="mr-1">✓</span>}
            {formatLabel(item)}
          </button>
        );
      })}
    </div>
  );
}

export function ProfileField({
  label,
  required = false,
  hint,
  error,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <p className="mb-2 text-sm font-semibold text-brand-muted">
        {label} {required && <span className="text-red-600">*</span>}{" "}
        {hint && <span className="font-normal">({hint})</span>}
      </p>
      {children}
      {error && (
        <p role="alert" className="mt-1.5 text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
