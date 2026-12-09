"use client";

import { useEffect, useState, type ReactElement } from "react";

type Me = { signed_in: boolean; balance?: number | null; plan?: string };

// A hero line that reads the visitor's session: server-rendered signed-out
// wording by default (what crawlers and signed-out visitors see), swapped for
// signed-in wording once /api/auth/me answers, so a signed-in user is never
// told to sign in again. Text only — marks, events and links stay untouched.
export function SignedInLede({
  mode,
  signedOut,
  className,
}: {
  mode: "home" | "cutout" | "account";
  signedOut: string;
  className?: string;
}): ReactElement {
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/auth/me", { headers: { accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : null))
      .then((m: Me | null) => {
        if (alive) setMe(m ?? { signed_in: false });
      })
      .catch(() => {
        if (alive) setMe({ signed_in: false });
      });
    return () => {
      alive = false;
    };
  }, []);

  const signedIn = me?.signed_in === true;
  if (!signedIn) return <p className={className}>{signedOut}</p>;

  let text: string;
  if (mode === "home") {
    text = "You're signed in — drop a photo or a clip below and process it now.";
  } else if (mode === "cutout") {
    text = "You're signed in — drop your image below to remove the background.";
  } else {
    const balance = typeof me?.balance === "number" ? me.balance : null;
    text =
      balance === null
        ? "You're signed in. Your usage, plan and every task you have run are below."
        : `You're signed in with ${balance} ${balance === 1 ? "credit" : "credits"}. Your usage, plan and every task you have run are below.`;
  }
  return (
    <p className={className} data-signed-in-lede={mode}>
      {text}
    </p>
  );
}
