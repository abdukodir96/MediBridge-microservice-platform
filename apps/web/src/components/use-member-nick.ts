"use client";

import { useSyncExternalStore } from "react";

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

const getSnapshot = () => localStorage.getItem("memberNick") ?? "";
const getServerSnapshot = () => "";

// The logged-in member's display name, "" when unknown (or on the server)
export function useMemberNick() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
