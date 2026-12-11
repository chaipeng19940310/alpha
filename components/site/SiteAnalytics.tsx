"use client";

// The owner's analytics tags: lib/site-config.json `analyticsTags` holds the
// GA4 measurement id, the Clarity project id, the Cloudflare Web Analytics
// token, the Google Tag Manager container id and the Plausible script address
// and domain. Shipsite keeps those values current from the owner's settings,
// so nothing here writes an id down: a later id change needs no code.
//
// Every vendor's bootstrap is ordinary code in the effect below (never script
// text), and each script element is appended to <head> on the production build
// only (NEXT_PUBLIC_BUILD_ENV=production) — a preview sends nothing to a
// vendor. It renders nothing at all.

import { useEffect } from "react";
import { siteConfig } from "@/lib/site-config";

type AnalyticsTags = {
  ga4?: string;
  gtm?: string;
  clarity?: string;
  cloudflare?: string;
  plausible?: { src?: string; domain?: string } | null;
};

const PRODUCTION = process.env.NEXT_PUBLIC_BUILD_ENV === "production";

/** A configured value, trimmed; anything missing or not a string is absent. */
function value(raw: unknown): string {
  return typeof raw === "string" ? raw.trim() : "";
}

/** A configured address worth loading: a parseable secure URL. */
function isSecureAddress(raw: string): boolean {
  if (!raw) return false;
  try {
    return new URL(raw).protocol === "https:";
  } catch {
    return false;
  }
}

/** One script tag in <head>, with the attributes its vendor reads. */
function loadScript(src: string, attributes: Record<string, string> = {}): void {
  if (!src) return;
  if (document.querySelector(`script[data-shipsite-analytics="${src}"]`)) return;
  const script = document.createElement("script");
  script.src = src;
  script.async = true;
  script.setAttribute("data-shipsite-analytics", src);
  for (const [name, content] of Object.entries(attributes)) script.setAttribute(name, content);
  document.head.appendChild(script);
}

export function SiteAnalytics() {
  useEffect(() => {
    if (!PRODUCTION) return;
    const tags = ((siteConfig as unknown as { analyticsTags?: AnalyticsTags | null }).analyticsTags ?? {}) as AnalyticsTags;
    const w = window as unknown as Record<string, any>;

    // Google Analytics 4.
    const ga4 = value(tags.ga4);
    if (ga4) {
      w.dataLayer = w.dataLayer || [];
      w.gtag = w.gtag || function () { w.dataLayer.push(arguments); };
      w.gtag("js", new Date());
      w.gtag("config", ga4);
      loadScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga4)}`);
    }

    // Google Tag Manager.
    const gtm = value(tags.gtm);
    if (gtm) {
      w.dataLayer = w.dataLayer || [];
      w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      loadScript(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtm)}`);
    }

    // Microsoft Clarity.
    const clarity = value(tags.clarity);
    if (clarity) {
      w.clarity = w.clarity || function () { (w.clarity.q = w.clarity.q || []).push(arguments); };
      loadScript(`https://www.clarity.ms/tag/${encodeURIComponent(clarity)}`);
    }

    // Cloudflare Web Analytics.
    const cloudflare = value(tags.cloudflare);
    if (cloudflare) {
      loadScript("https://static.cloudflareinsights.com/beacon.min.js", { "data-cf-beacon": JSON.stringify({ token: cloudflare }) });
    }

    // Plausible: the address comes from the config, never from this file.
    const plausibleSrc = value(tags.plausible?.src);
    const plausibleDomain = value(tags.plausible?.domain);
    if (isSecureAddress(plausibleSrc) && plausibleDomain) {
      loadScript(plausibleSrc, { "data-domain": plausibleDomain, defer: "" });
    }
  }, []);
  return null;
}
