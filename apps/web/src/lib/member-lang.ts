import type { MemberLang } from "@/lib/graphql/clinics";

// The site's locales (en, zh, ko, ja) are the API's languages in lower case
export const memberLangFor = (locale: string): MemberLang => locale.toUpperCase() as MemberLang;
