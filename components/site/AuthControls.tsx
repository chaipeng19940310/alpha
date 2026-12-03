"use client";

import { useEffect, useState } from "react";
import type { ReactElement } from "react";
import { uiStringsFor } from "../../lib/ui-strings";

const t = uiStringsFor("en");

type Me = { signed_in: boolean; user?: { sub?: string; email?: string } };

// The header's sign-in island. The real control is the server-rendered
// default: the owner's Google client is connected on both Workers, so the
// sign-in link is exported with the page and the platform's login marker is
// present before any client fetch resolves. When /api/auth/config ever
// answers sign_in_ready=false, the control downgrades to the honest disabled
// button; with a live session the account pair replaces it.
export function AuthControls(): ReactElement {
  const [ready, setReady] = useState<boolean>(true);
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/auth/config", { headers: { accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : null))
      .then((c: { sign_in_ready?: boolean } | null) => {
        if (alive) setReady(Boolean(c?.sign_in_ready));
      })
      .catch(() => {
        // Config unreachable keeps the live control: the owner's keys are on
        // the Workers, and /api/auth/google/start answers for itself.
        if (alive) setReady(true);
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

  if (!ready) {
    return (
      <button type="button" className="signin" disabled>
        {t.signInComingSoon}
      </button>
    );
  }

  const here = typeof window === "undefined" ? "/" : window.location.pathname;
  return (
    <a
      className="signin"
      data-shipsite-google-login="true"
      href={`/api/auth/google/start?return=${encodeURIComponent(here)}`}
    >
      {t.signIn}
    </a>
  );
}
