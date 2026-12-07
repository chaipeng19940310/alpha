"use client";

import { useEffect } from "react";
import { siteConfig } from "../../lib/site-config";

// The owner's analytics measurement, rendered on the production build only
// (previews never measure). The ids live in lib/site-config.json's
// `analyticsTags`, which the platform keeps current from the owner's settings:
// an id change needs no code change here. Each vendor loads only when its key
// is present.
//
// Every vendor's bootstrap is ordinary code (no script-text injection), and
// the only external addresses this file names are the vendors' own script
// endpoints: googletagmanager.com, clarity.ms, static.cloudflareinsights.com,
// and the Plausible src read from the config.
declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
  }
}

function appendScript(src: string, attributes: Record<string, string> = {}): void {
  const script = document.createElement("script");
  script.src = src;
  script.async = true;
  for (const [name, value] of Object.entries(attributes)) script.setAttribute(name, value);
  document.head.appendChild(script);
}

export function AnalyticsTags() {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return;

    const tags = siteConfig.analyticsTags;
    if (!tags || typeof tags !== "object") return;

    // Google Analytics 4: the gtag bootstrap, then gtag.js with the id.
    if (typeof tags.ga4 === "string" && tags.ga4.trim() !== "") {
      const ga4 = tags.ga4.trim();
      window.dataLayer = window.dataLayer || [];
      const gtag = function gtag(...args: unknown[]): void {
        window.dataLayer?.push(args);
      };
      window.gtag = gtag;
      gtag("js", new Date());
      gtag("config", ga4);
      appendScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga4)}`);
    }

    // Microsoft Clarity: the queue bootstrap, then the session-recording tag.
    if (typeof tags.clarity === "string" && tags.clarity.trim() !== "") {
      const clarityId = tags.clarity.trim();
      window.clarity =
        window.clarity ||
        function clarity(...args: unknown[]) {
          const c = window.clarity;
          if (c) (c.q = c.q || []).push(args);
        };
      appendScript(`https://www.clarity.ms/tag/${encodeURIComponent(clarityId)}`);
    }

    // Google Tag Manager: the dataLayer gtm.start event, then the container.
    if (typeof tags.gtm === "string" && tags.gtm.trim() !== "") {
      const gtmId = tags.gtm.trim();
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      appendScript(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtmId)}`);
    }

    // Cloudflare Web Analytics: the beacon, carrying its token as an attribute.
    if (typeof tags.cloudflare === "string" && tags.cloudflare.trim() !== "") {
      appendScript("https://static.cloudflareinsights.com/beacon.min.js", {
        "data-cf-beacon": JSON.stringify({ token: tags.cloudflare.trim() }),
      });
    }

    // Plausible: the configured src (self-hosted or plausible.io) with the
    // site domain it reports.
    const plausible = tags.plausible;
    if (plausible && typeof plausible.src === "string" && plausible.src.trim() !== "") {
      const attributes: Record<string, string> = {};
      if (typeof plausible.domain === "string" && plausible.domain.trim() !== "") {
        attributes["data-domain"] = plausible.domain.trim();
      }
      appendScript(plausible.src.trim(), attributes);
    }
  }, []);

  return null;
}
