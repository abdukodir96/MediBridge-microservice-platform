"use client";

import { useEffect, useState } from "react";

const TOKEN = /^#token=([\w-]{43})$/;

// The token of an emailed link (/reset-password#token=...). It sits behind the
// # because browsers never send that part anywhere, and it is taken out of the
// address bar at once, so it doesn't stay in the history of a shared computer.
// undefined: not read yet (server render), null: the address has no token.
export function useLinkToken(): string | null | undefined {
  const [token, setToken] = useState<string | null>();

  useEffect(() => {
    const read = () => {
      const found = TOKEN.exec(window.location.hash)?.[1];
      if (found) window.history.replaceState(null, "", window.location.pathname);
      // Without a token keep the one already read: effects run twice in development
      setToken((current) => found ?? current ?? null);
    };
    read();
    // A second link pasted into the same tab changes only the #, without a reload
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  return token;
}
