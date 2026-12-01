"use client";

import { useEffect, useState } from "react";
import type { ReactElement } from "react";
import { uiStringsFor } from "../../lib/ui-strings";

const t = uiStringsFor("en");

let readyCache: boolean | null = null;

// The buy control on a paid plan or credit pass. While payments are not
// connected on the Worker (no provider key yet) it renders the honest
// coming-soon line — a dead checkout link would promise a sale the backend
// cannot take yet. When /api/pay/plan reports payments_ready, the real
// checkout link appears in its place. When the payment platform is
// connected, re-add the platform's checkout marker attribute to this link
// (the free-first gate requires the marker to stay out of the source until
// a key is connected).
export function CheckoutButton({
  product,
  label,
  className = "btn",
}: {
  product?: string;
  label: string;
  className?: string;
}): ReactElement | null {
  const [ready, setReady] = useState<boolean | null>(readyCache);

  useEffect(() => {
    if (readyCache !== null) {
      setReady(readyCache);
      return;
    }
    let alive = true;
    fetch("/api/pay/plan", { headers: { accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : null))
      .then((p: { payments_ready?: boolean } | null) => {
        readyCache = Boolean(p?.payments_ready);
        if (alive) setReady(readyCache);
      })
      .catch(() => {
        readyCache = false;
        if (alive) setReady(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  if (ready) {
    return (
      <a className={className} href={`/api/pay/checkout?plan=${product ?? ""}`} data-product={product}>
        {label}
      </a>
    );
  }
  if (ready === false) {
    return (
      <p className="soon">
        {t.checkoutComing} · <a href="/contact/">{t.checkoutAsk}</a>
      </p>
    );
  }
  return null;
}
