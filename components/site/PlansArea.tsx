"use client";

import { useEffect, useId, useRef, useState } from "react";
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
};

function Card({ c, paymentsReady }: { c: PlanCard; paymentsReady: boolean | null }) {
  const id = useId();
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
      {c.free ? (
        <a className="btn ghost" href={c.ctaHref}>
          {c.ctaLabel}
        </a>
      ) : c.comparison ? (
        <span className="buy-row">
          <a
            className="btn ghost buy"
            href={`/api/pay/checkout?plan=${c.product}`}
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
            href={`/api/pay/checkout?plan=${c.product}`}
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
  const [retry, setRetry] = useState<{ plan: string; label: string } | null>(null);
  // The page rebuilds these lists on every render, so the note is read once on
  // mount from the latest lists (a dependency on their identity would re-run
  // this effect forever).
  const lists = useRef({ monthly, yearly });
  useEffect(() => {
    lists.current = { monthly, yearly };
  }, [monthly, yearly]);
  useEffect(() => {
    const { monthly, yearly } = lists.current;
    const params = new URLSearchParams(window.location.search);
    const reason = params.get("checkout") ?? "";
    const notes: Record<string, string> = {
      cancelled: "Checkout was cancelled — you were not charged. You can start again any time.",
      sign_in_failed: "Signing in did not finish, so checkout did not open. You were not charged.",
      google_auth_not_configured: "Sign-in is not connected yet, so checkout cannot open. You were not charged.",
      unknown_plan: "That plan is not available any more. Pick one below.",
      coming_soon: "Checkout is not open yet.",
      unavailable: "Checkout is not available right now. Please try again shortly.",
      error: "Checkout could not be started. Please try again.",
    };
    const note = notes[reason] ?? null;
    if (!note) return;
    setCheckoutNote(note);
    // A checkout that did not complete offers the same plan again, right here:
    // the visitor has just come back from payment and must not have to hunt
    // for the button they pressed.
    if (!["cancelled", "sign_in_failed", "google_auth_not_configured", "unavailable", "error"].includes(reason)) return;
    const cards = [...monthly, ...yearly].filter((c) => c.product && !c.free);
    const wanted = params.get("plan");
    const card = cards.find((c) => c.product === wanted) ?? cards.find((c) => c.product === "starter") ?? cards[0];
    if (card?.product) setRetry({ plan: card.product, label: card.name });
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
        <div className="checkout-note">
          <p role="status">{checkoutNote}</p>
          {retry ? (
            <a
              className="btn primary checkout-retry"
              href={`/api/pay/checkout?plan=${retry.plan}`}
              data-shipsite-checkout="true"
              data-shipsite-moment="cancelled-retry"
              data-product={retry.plan}
            >
              {`Try ${retry.label} again`}
            </a>
          ) : null}
        </div>
      ) : null}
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
          <Card key={`m-${c.name}`} c={c} paymentsReady={paymentsReady} />
        ))}
      </div>
      <div className="plans" hidden={period !== "year"}>
        {yearly.map((c) => (
          <Card key={`y-${c.name}`} c={c} paymentsReady={paymentsReady} />
        ))}
      </div>
    </>
  );
}
