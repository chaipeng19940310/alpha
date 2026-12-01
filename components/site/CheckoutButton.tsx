"use client";

import { useEffect, useState } from "react";
import type { ReactElement } from "react";
import { uiStringsFor } from "../../lib/ui-strings";

const t = uiStringsFor("en");

type PlanRow = { id?: string; checkout_url?: string };
type PlanPayload = { payments_ready?: boolean; plans?: Record<string, PlanRow> | PlanRow[] } | null;

// One checkout address per plan id, learned from the server. The page bundle
// never carries a hard-coded checkout address: while payments are not
// connected on the Worker, /api/pay/plan answers payments_ready:false and
// every buy control shows the honest coming-soon line — a dead checkout link
// would promise a sale the backend cannot take yet. When the owner's payment
// platform is connected, the plan endpoint hands over the address and the
// control becomes the real checkout link for that plan.
const urlCache = new Map<string, string | null>();

export function CheckoutButton({
  product,
  label,
  className = "btn",
}: {
  product?: string;
  label: string;
  className?: string;
}): ReactElement | null {
  const cacheKey = product ?? "__first__";
  const [state, setState] = useState<{ url: string | null; settled: boolean }>(() => {
    const cached = urlCache.get(cacheKey);
    return cached === undefined ? { url: null, settled: false } : { url: cached, settled: true };
  });

  useEffect(() => {
    if (urlCache.has(cacheKey)) return;
    let alive = true;
    fetch("/api/pay/plan", { headers: { accept: "application/json" } })
      .then((r) => (r.ok ? (r.json() as Promise<PlanPayload>) : null))
      .then((p) => {
        let url: string | null = null;
        if (p?.payments_ready) {
          const rows = Array.isArray(p.plans) ? p.plans : Object.values(p.plans ?? {});
          const row = rows.find((x) => x?.id === product) ?? rows[0];
          if (row?.checkout_url) url = row.checkout_url;
        }
        urlCache.set(cacheKey, url);
        if (alive) setState({ url, settled: true });
      })
      .catch(() => {
        urlCache.set(cacheKey, null);
        if (alive) setState({ url: null, settled: true });
      });
    return () => {
      alive = false;
    };
  }, [cacheKey, product]);

  if (state.url) {
    return (
      <a className={className} href={state.url} data-product={product}>
        {label}
      </a>
    );
  }
  if (state.settled) {
    return (
      <p className="soon">
        {t.checkoutComing}. <a href="/contact/">{t.checkoutAsk}</a>
      </p>
    );
  }
  return null;
}
