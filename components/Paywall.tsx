"use client";

import type { ReactElement } from "react";

// The site's standard paid-offer card for a paywall moment: exactly one paid
// choice — the entry offer — with what it buys set against the free allowance
// and the free workaround kept as one secondary line. The card renders in the
// flow, directly under the control that hit the limit, so it never covers the
// tool's own primary action.
//
// Funnel marking is delegated: the CTA carries data-shipsite-cta plus moment
// and offer, and the site's telemetry recorder turns the click into cta_click.
// The card itself never fires an event.

export type PaywallOffer = {
  /** Funnel offer id, e.g. "starter-intro". */
  id: string;
  /** The checkout plan the offer opens, e.g. "starter". */
  tierId: string;
  button: string;
  terms: string;
  href: string;
};

export function OfferCard({
  offer,
  moment,
  headline,
  compare,
  bullets,
  secondary,
  comparison,
}: {
  offer: PaywallOffer;
  moment: string;
  headline: string;
  compare: string;
  bullets: string[];
  secondary: string;
  /** One quiet comparison line naming the other paid options — never a second button. */
  comparison?: string;
}): ReactElement {
  return (
    <aside
      className="offercard"
      data-shipsite-paywall="true"
      data-shipsite-moment={moment}
      data-shipsite-offer={offer.id}
    >
      <p className="offercard-head">{headline}</p>
      <p className="offercard-compare">{compare}</p>
      <ul className="offercard-list">
        {bullets.map((b) => (
          <li key={b}>{b}</li>
        ))}
      </ul>
      <div className="offer-cta-row">
        <a
          className="dl offer-cta"
          href={offer.href}
          data-shipsite-checkout="true"
          data-shipsite-cta="true"
          data-shipsite-moment={moment}
          data-shipsite-offer={offer.id}
          data-product={offer.tierId}
        >
          {offer.button}
        </a>
        <span className="stripe-mark" aria-label="Secure payment by Stripe">
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false">
            <path
              fill="currentColor"
              d="M10.5 1.5 4 3v6.6c0 3.7-1 4.9-2.5 5.5.6 2.9 1.6 5 3.4 7.4 2.9-1.3 5.6-4.3 5.6-9.3V1.5Z"
              transform="translate(6 0)"
            />
          </svg>
          Secure payment by Stripe
        </span>
      </div>
      <p className="offercard-terms">{offer.terms}</p>
      <p className="offercard-billing">Billed through Stripe. Cancel anytime.</p>
      {comparison ? <p className="offercard-secondary">{comparison}</p> : null}
      <p className="offercard-secondary">{secondary}</p>
    </aside>
  );
}
