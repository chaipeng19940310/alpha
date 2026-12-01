"use client";

import { useState } from "react";
import { uiStringsFor } from "../../lib/ui-strings";
import { CheckoutButton } from "./CheckoutButton";

const t = uiStringsFor("en");

// One card per plan, the billing period behind a two-button toggle that opens
// on monthly (price_display.default_billing). Annual plans are the yearly
// view behind the toggle; checkout links carry the plan product id.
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
  product?: string;
  free?: boolean;
  ctaLabel: string;
  ctaHref: string;
};

function Card({ c }: { c: PlanCard }) {
  return (
    <div className={`plan${c.popular ? " popular" : ""}`}>
      <h3>
        {c.name}
        {c.popular ? <span className="plan-tag">{t.planPopular}</span> : null}
      </h3>
      <p className="price-line">
        <span className="price">{c.price}</span>
        {c.was ? <s className="price-was">{c.was}</s> : null}
      </p>
      {c.per ? <p className="per">{c.per}</p> : null}
      {c.then ? <p className="price-then">{c.then}</p> : null}
      {c.billed ? <p className="price-then">{c.billed}</p> : null}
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
      ) : (
        <CheckoutButton href={c.ctaHref} product={c.product} label={c.ctaLabel} />
      )}
    </div>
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
  const plans = period === "month" ? monthly : yearly;
  return (
    <>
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
      <div className="plans">
        {plans.map((c) => (
          <Card key={c.name} c={c} />
        ))}
      </div>
    </>
  );
}
