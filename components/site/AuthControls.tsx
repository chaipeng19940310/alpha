"use client";

import { useEffect, useState } from "react";
import type { ReactElement } from "react";
import { uiStringsFor } from "../../lib/ui-strings";

const t = uiStringsFor("en");

type Me = { signed_in: boolean; user?: { sub?: string; email?: string } };

// The header's sign-in island. It renders nothing until the backend answers:
// while Google sign-in is not connected on the Worker (no client id yet) the
// header shows no entry point at all — a dead sign-in control would promise
// something the backend cannot do yet. When /api/auth/config reports
// sign_in_ready, the real control appears; with a live session the account
// pair replaces it. When sign-in is connected, re-add the platform's login
// marker attribute to this link (the free-first gate requires the marker to
// stay out of the source until a key is connected).
export function AuthControls(): ReactElement | null {
  const [ready, setReady] = useState<boolean | null>(null);
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/auth/config", { headers: { accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : null))
      .then((c: { sign_in_ready?: boolean } | null) => {
        if (alive) setReady(Boolean(c?.sign_in_ready));
      })
      .catch(() => {
        if (alive) setReady(false);
      });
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

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    window.location.assign("/");
  }

  if (me?.signed_in) {
    return (
      <span className="accountlink">
        <a href="/account/">{t.account}</a>
        <button type="button" className="signin" onClick={signOut}>
          {t.signOut}
        </button>
      </span>
    );
  }

  if (ready) {
    return (
      <a
        className="signin"
        href={`/api/auth/google/start?return=${encodeURIComponent(
          window.location.pathname,
        )}`}
      >
        {t.signIn}
      </a>
    );
  }

  return null;
}
