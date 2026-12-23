"use client";

// The site's own record of a buy press (cta_click): every checkout control
// on the site carries the funnel's marks, so one capture listener here
// records the press at the moment it happens, with a sendBeacon first, even
// when the click navigates straight to the payment provider. The selling
// funnel kit reports the same press; track()'s repeat window and the shared
// tags keep one row for it.
import { useEffect } from "react";
import { track } from "@/lib/shipsite-events";

const TAG = /^[a-z0-9][a-z0-9_.-]{0,39}$/i;

export function SiteCtaReporter(): null {
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const control = target.closest<HTMLElement>("[data-shipsite-cta], [data-shipsite-checkout]");
      if (!control || control.closest("[disabled], [aria-disabled=true]")) return;
      const props: Record<string, unknown> = {};
      for (const [field, attribute] of [
        ["moment", "data-shipsite-moment"],
        ["offer_id", "data-shipsite-offer"],
        ["variant", "data-shipsite-variant"],
        ["plan_id", "data-product"],
      ] as const) {
        const value = control.getAttribute(attribute);
        if (value && TAG.test(value)) props[field] = value;
      }
      track("cta_click", props);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  return null;
}
