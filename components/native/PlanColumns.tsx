"use client";

// The pricing page's paid plans: one column for the subscription sizes and one
// for the one-time pack. Each column lists its sizes as a vertical list of
// selectable rows (data-shipsite-plan-option, data-product) that show the
// cloud uses, the price and the price per use, and one buy button under the
// list buys the row the visitor picked.

import { useState } from "react";

export type PlanOption = {
  product: string;
  name: string;
  size: string;
  price: string;
  perUse: string;
  note: string;
  recommended?: boolean;
};

export type PlanColumnData = {
  title: string;
  options: PlanOption[];
};

export function PlanColumns({
  columns,
  buyLabels,
}: {
  columns: PlanColumnData[];
  buyLabels: Record<string, string>;
}) {
  const [selected, setSelected] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      columns.map((col) => [col.title, (col.options.find((o) => o.recommended) ?? col.options[0]).product]),
    ),
  );
  return (
    <>
      {columns.map((col, index) => {
        const picked = selected[col.title] ?? col.options[0].product;
        return (
          <article
            className={`ac-plan${index === 0 ? " ac-plan-hl" : ""}`}
            key={col.title}
            data-shipsite-paywall="true"
            data-offer-reason="pricing"
            data-shipsite-moment="page"
            data-shipsite-offer={picked}
          >
            <h3 className="ac-plan-name">{col.title}</h3>
            <div className="ac-plan-opts" role="radiogroup" aria-label={`${col.title} sizes`}>
              {col.options.map((option) => (
                <label
                  key={option.product}
                  className={`ac-opt${picked === option.product ? " ac-opt-on" : ""}`}
                  data-shipsite-plan-option
                  data-product={option.product}
                >
                  <input
                    type="radio"
                    name={`plan-${index}`}
                    value={option.product}
                    checked={picked === option.product}
                    onChange={() => setSelected((current) => ({ ...current, [col.title]: option.product }))}
                  />
                  <span className="ac-opt-body">
                    <span className="ac-opt-name">
                      {option.name}
                      {option.recommended ? <span className="ac-opt-badge">Recommended</span> : null}
                    </span>
                    <span className="ac-opt-size">{option.size}</span>
                    <span className="ac-opt-nums">
                      <strong>{option.price}</strong>{option.product === "pro-year" ? " · Save 17%" : ""} · {option.perUse}
                    </span>
                    <span className="ac-opt-note">{option.note}</span>
                  </span>
                </label>
              ))}
            </div>
            <div className="ac-plan-cta">
              <a
                className={index === 0 ? "ac-buy" : "ac-quiet-cta"}
                href={`/api/pay/checkout?plan=${picked}`}
                data-shipsite-checkout
                data-product={picked}
                data-shipsite-cta
                data-shipsite-moment="page"
                data-shipsite-offer={picked}
              >
                {buyLabels[picked] ?? "Buy"}
              </a>
            </div>
          </article>
        );
      })}
    </>
  );
}
