"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useRouter } from "@/lib/plain-navigation";
import { AdminShell } from "@/components/admin-shell";

// Logging in or out always leaves this page, so there is nothing to follow
const subscribe = () => () => {};
const isAdmin = () => localStorage.getItem("memberType") === "ADMIN";

// Client-side route guard. This is a UI convenience, not the real security
// boundary — every admin mutation/query is independently enforced by
// RolesGuard on the backend regardless of what this check does. But unlike
// the patient/clinic dashboards (an empty list leaking is a non-issue), an
// unguarded /admin would let anyone with the URL see clinic data rendered
// in the UI, so this gets a same-turn guard instead of "later."
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  // null while the server-rendered page hydrates: the server can't see
  // localStorage, and rendering something else than it did is React error 418
  const authorized = useSyncExternalStore<boolean | null>(subscribe, isAdmin, () => null);

  useEffect(() => {
    if (authorized === false) router.replace("/login");
  }, [authorized, router]);

  if (!authorized) return null;

  return <AdminShell>{children}</AdminShell>;
}
