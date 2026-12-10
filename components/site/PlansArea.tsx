"use client";

import { useEffect, useId, useState } from "react";
import { uiStringsFor } from "../../lib/ui-strings";

const t = uiStringsFor("en");

// One card per plan, the billing period behind a two-button toggle that opens
// on monthly (price_display.default_billing). Both periods' cards stay in the
// page's HTML; the toggle only switches which set shows (the unselected set is
// hidden, so assistive technology and page readers never encounter duplicates).
// Checkout links carry the plan's product id: /api/pay/plan reports whether the
// owner's payment keys are connected, without claiming a checkout succeeded.
export type PlanCard = {
  name: string;
  forLine: string;
  price: string;
  per?: string;
  was?: string;
  then?: string;
  save?: string;
  billed?: string;
  features: string[];
  popular?: boolean;
  comparison?: boolean;
  product?: string;
  free?: boolean;
  ctaLabel: string;
  ctaHref?: string;
  ctaMoment?: string;
  ctaOffer?: string;
  // The entry offer, said before this card's own paid control (the owner's
  // rule: every paid control leads with Starter's $1.49 first month, and the
  // numbers are the contract's own — 30 credits free, 200 on Starter).
  entryLead?: string;
};

function planName(plan: string) {
  return (
    {
      starter: "Starter",
      "starter-annual": "Starter yearly",
      pro: "Pro",
      "pro-annual": "Pro yearly",
      "pass-500": "the 500-credit pass",
    }[plan] ?? "Your plan"
  );
}

function Card({ c, paymentsReady, consent }: { c: PlanCard; paymentsReady: boolean | null; consent: boolean }) {
  const id = useId();
  // Consent rides on the checkout link the visitor chose: the Worker keeps the
  // abandoned checkout (plan + offer) only for a visitor who asked to be
  // reminded, and the pricing page offers it back once when they return.
  const checkoutHref = (plan?: string) => `/api/pay/checkout?plan=${plan}${consent ? "&consent=1" : ""}`;
  return (
    <article className={`plan${c.popular ? " popular" : ""}${c.comparison ? " comparison" : ""}`} aria-labelledby={`${id}-name`} aria-describedby={`${id}-terms`}>
      <header className="plan-head">
        <h3 id={`${id}-name`}>{c.name}</h3>
        {c.popular ? <span className="plan-tag">{t.planPopular}</span> : null}
      </header>
      <div id={`${id}-terms`}>
        <p className="price-line">
          <span className="price">{c.price}</span>
          {c.was ? <s className="price-was">{c.was}</s> : null}
        </p>
        {c.per ? <p className="per">{c.per}</p> : null}
        {c.then ? <p className="price-then">{c.then}</p> : null}
        {c.billed ? <p className="price-then">{c.billed}</p> : null}
      </div>
      {c.save ? <p className="price-save">{c.save}</p> : null}
      {c.forLine ? <p className="for">{c.forLine}</p> : null}
      <ul>
        {c.features.map((f, i) => (
          <li key={i}>{f}</li>
        ))}
      </ul>
      {!c.free && c.entryLead ? <p className="entry-lead">{c.entryLead}</p> : null}
      {c.free ? (
        <a className="btn ghost" href={c.ctaHref}>
          {c.ctaLabel}
        </a>
      ) : c.comparison ? (
        <span className="buy-row">
          <a
            className="btn ghost buy"
            href={checkoutHref(c.product)}
            data-shipsite-checkout="true"
            data-shipsite-cta="true"
            data-shipsite-moment={c.ctaMoment ?? "page"}
            data-shipsite-offer={c.ctaOffer ?? c.product}
            aria-describedby={`${id}-terms`}
            data-product={c.product}
          >
            {c.ctaLabel}
          </a>
          <span className="stripe-mark">
            <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false">
              <path
                fill="currentColor"
                d="M10.5 1.5 4 3v6.6c0 3.7-1 4.9-2.5 5.5.6 2.9 1.6 5 3.4 7.4 2.9-1.3 5.6-4.3 5.6-9.3V1.5Z"
                transform="translate(6 0)"
              />
            </svg>
            Secure payment by Stripe
          </span>
        </span>
      ) : (
        <>
          <span className="buy-row">
          <a
            className="btn primary buy"
            href={checkoutHref(c.product)}
            data-shipsite-checkout="true"
            data-shipsite-cta="true"
            data-shipsite-moment={c.ctaMoment ?? "page"}
            data-shipsite-offer={c.ctaOffer ?? c.product}
            aria-describedby={`${id}-terms`}
            data-product={c.product}
          >
            {c.ctaLabel}
          </a>
          <span className="stripe-mark">
            <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false">
              <path
                fill="currentColor"
                d="M10.5 1.5 4 3v6.6c0 3.7-1 4.9-2.5 5.5.6 2.9 1.6 5 3.4 7.4 2.9-1.3 5.6-4.3 5.6-9.3V1.5Z"
                transform="translate(6 0)"
              />
            </svg>
            Secure payment by Stripe
          </span>
        </span>
          {c.then ? <p className="price-billing">Billed through Stripe. Cancel anytime.</p> : null}
        </>
      )}
      {!c.free && paymentsReady === false ? <p className="soon">{t.checkoutComing}.</p> : null}
    </article>
  );
}

// What each plan is sold with, in the pricing contract's own numbers, so the
// recovery banner never shows one plan's price under another plan's name.
const PLAN_OFFER: Record<string, string> = {
  starter: "$1.49 for your first month, then $9/month, 200 credits a month instead of the free 30.",
  "starter-annual": "$90 a year ($7.50/month), 200 credits a month instead of the free 30.",
  pro: "$24/month, 600 credits a month instead of the free 30.",
  "pro-annual": "$240 a year ($20/month), 600 credits a month instead of the free 30.",
  "pass-500": "$19 for 500 credits, valid 31 days, on top of the free 30 a month.",
};

export function PlansArea({
  monthly,
  yearly,
}: {
  monthly: PlanCard[];
  yearly: PlanCard[];
}) {
  const [period, setPeriod] = useState<"month" | "year">("month");
  const [paymentsReady, setPaymentsReady] = useState<boolean | null>(null);
  // Coming back from a checkout that did not complete: say so plainly, never
  // leave the visitor on a silently reloaded pricing page.
  const [checkoutNote, setCheckoutNote] = useState<string | null>(null);
  const [notePlan, setNotePlan] = useState<string | null>(null);
  // "Keep my place": the one consent the abandoned-checkout recovery needs.
  // Off by default; when the visitor ticks it the checkout link carries
  // ?consent=1 and the Worker keeps the plan they were buying.
  const [consent, setConsent] = useState(false);
  const [recovery, setRecovery] = useState<{ plan: string; offer: string | null } | null>(null);
  const [recoveryOff, setRecoveryOff] = useState(false);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const note = {
      cancelled: "Checkout was cancelled — you were not charged. Nothing was billed to your card.",
      unknown_plan: "That plan is not available any more. Pick one below.",
      coming_soon: "Checkout is not open yet.",
      unavailable: "Checkout is not available right now. Please try again shortly.",
      error: "Checkout could not be started. Please try again.",
    }[params.get("checkout") ?? ""] ?? null;
    if (note) setCheckoutNote(note);
    if (params.get("checkout")) setNotePlan(params.get("plan"));
  }, []);
  // A returning visitor who consented sees the offer they left, once.
  useEffect(() => {
    let alive = true;
    fetch("/api/pay/recovery", { signal: AbortSignal.timeout(8000) })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { plan?: string | null; offer_id?: string | null } | null) => {
        if (alive && d && d.plan) setRecovery({ plan: d.plan, offer: d.offer_id ?? null });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    let alive = true;
    fetch("/api/pay/plan")
      .then((r) => (r.ok ? r.json() : null))
      .then((p) => {
        if (alive) setPaymentsReady(Boolean(p && p.payments_ready));
      })
      .catch(() => {
        if (alive) setPaymentsReady(null);
      });
    return () => {
      alive = false;
    };
  }, []);
  return (
    <>
      {checkoutNote ? (
        <p className="checkout-note" role="status">
          {checkoutNote}{" "}
          {notePlan ? (
            <a
              className="btn primary buy retry"
              href={`/api/pay/checkout?plan=${notePlan}${notePlan === "starter" ? "&offer=starter-intro" : ""}&resume=1${consent ? "&consent=1" : ""}`}
              data-shipsite-checkout="true"
              data-shipsite-cta="true"
              data-shipsite-moment="checkout-retry"
              data-shipsite-offer={notePlan === "starter" ? "starter-intro" : notePlan}
            >
              Try the payment again
            </a>
          ) : null}
        </p>
      ) : null}
      {recovery && !recoveryOff && !checkoutNote ? (
        <aside className="recovery" role="region" aria-label="Your unfinished checkout">
          <p>
            <strong>{planName(recovery.plan)} is still here.</strong> You started checkout and did not
            finish — nothing was charged. {PLAN_OFFER[recovery.plan] ?? ""}
          </p>
          <span className="recovery-actions">
            <a
              className="btn primary buy"
              href={`/api/pay/checkout?plan=${recovery.plan}${recovery.offer ? `&offer=${recovery.offer}` : ""}&resume=1&consent=1`}
              data-shipsite-checkout="true"
              data-shipsite-cta="true"
              data-shipsite-moment="recovery"
              data-shipsite-offer={recovery.offer ?? recovery.plan}
            >
              Pick it up where I left it
            </a>
            <button type="button" className="link-quiet" onClick={() => setRecoveryOff(true)}>
              Not now
            </button>
          </span>
        </aside>
      ) : null}
      <label className="consent">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>
          Keep my place: if I do not finish paying, show me the plan I picked when I come back.
        </span>
      </label>
      <div className="billing" role="group" aria-label={t.billingLabel}>
        <button
          type="button"
          aria-pressed={period === "month"}
          onClick={() => setPeriod("month")}
        >
          {t.billingMonthly}
        </button>
        <button
          type="button"
          aria-pressed={period === "year"}
          onClick={() => setPeriod("year")}
        >
          {t.billingYearly}
        </button>
      </div>
      <div className="plans" hidden={period !== "month"}>
        {monthly.map((c) => (
          <Card key={`m-${c.name}`} c={c} paymentsReady={paymentsReady} consent={consent} />
        ))}
      </div>
      <div className="plans" hidden={period !== "year"}>
        {yearly.map((c) => (
          <Card key={`y-${c.name}`} c={c} paymentsReady={paymentsReady} consent={consent} />
        ))}
      </div>
    </>
  );
}
