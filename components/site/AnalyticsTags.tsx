"use client";

import { useEffect } from "react";

// The owner's analytics tags (public ids, from lib/site-config.json
// analyticsTags). Rendered on the production build only; never on a preview.
// The component draws nothing: on the first client render it reads the config
// value and appends one script element per vendor whose key is present, with
// each vendor's bootstrap written as ordinary code (a command queue), never as
// script text. Each tag is injected once per page load, however often the
// chrome re-renders.
type TagShape = {
  ga4?: string;
  clarity?: string;
  gtm?: string;
  cloudflare?: string;
  plausible?: { src?: string; domain?: string };
};

const injected = new Set<string>();

function appendScript(src: string, attrs: Record<string, string> = {}) {
  if (injected.has(src)) return;
  injected.add(src);
  const el = document.createElement("script");
  el.async = true;
  el.src = src;
  for (const [key, value] of Object.entries(attrs)) {
    el.setAttribute(key, value);
  }
  document.head.appendChild(el);
}

export function AnalyticsTags({ tags }: { tags?: TagShape | string[] }): null {
  useEffect(() => {
    // Analytics ships with the production build only; a preview stays clean.
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return;
    const shape: TagShape | null =
      tags && !Array.isArray(tags) && typeof tags === "object" ? (tags as TagShape) : null;
    if (!shape) return;
    const w = window as unknown as {
      dataLayer?: unknown[];
      gtag?: (...args: unknown[]) => void;
      clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
    };

    // GA4: gtag.js with analyticsTags.ga4.
    if (shape.ga4 && shape.ga4.trim() !== "") {
      const ga4 = shape.ga4.trim();
      const layer: unknown[] = w.dataLayer || [];
      w.dataLayer = layer;
      if (!w.gtag) {
        w.gtag = function gtag() {
          layer.push(arguments);
        };
      }
      w.gtag("js", new Date());
      w.gtag("config", ga4);
      appendScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga4)}`);
    }

    // Microsoft Clarity: its tag with analyticsTags.clarity.
    if (shape.clarity && shape.clarity.trim() !== "") {
      const clarity = shape.clarity.trim();
      if (!w.clarity) {
        const queue = function clarityQ(...args: unknown[]) {
          (queue.q = queue.q || []).push(args);
        } as ((...args: unknown[]) => void) & { q?: unknown[] };
        w.clarity = queue;
      }
      appendScript(`https://www.clarity.ms/tag/${encodeURIComponent(clarity)}`);
    }

    // Google Tag Manager: the dataLayer gtm.start event, then gtm.js.
    if (shape.gtm && shape.gtm.trim() !== "") {
      const gtm = shape.gtm.trim();
      const gtmLayer: unknown[] = w.dataLayer || [];
      w.dataLayer = gtmLayer;
      gtmLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      appendScript(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtm)}`);
    }

    // Cloudflare Web Analytics: the beacon with its token attribute.
    if (shape.cloudflare && shape.cloudflare.trim() !== "") {
      appendScript("https://static.cloudflareinsights.com/beacon.min.js", {
        "data-cf-beacon": JSON.stringify({ token: shape.cloudflare.trim() }),
      });
    }

    // Plausible: the config's own script src with its data-domain.
    const plausible = shape.plausible;
    if (plausible && typeof plausible.src === "string" && plausible.src.trim() !== "") {
      const attrs: Record<string, string> = {};
      if (typeof plausible.domain === "string" && plausible.domain.trim() !== "") {
        attrs["data-domain"] = plausible.domain.trim();
      }
      appendScript(plausible.src.trim(), attrs);
    }
  }, [tags]);
  return null;
}
