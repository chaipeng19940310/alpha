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
      <p className="offercard-terms">{offer.terms}</p>
      {comparison ? <p className="offercard-secondary">{comparison}</p> : null}
      <p className="offercard-secondary">{secondary}</p>
    </aside>
  );
}
