"use client";

import { useEffect } from "react";

// The owner's GA4 tags (public ids, from lib/site-config.json analyticsTags).
// They load after hydration: one script element per tag appended at runtime,
// with the standard gtag command queue set up beside it. Each id is injected
// once per page load, however often the chrome re-renders.
const injectedTags = new Set<string>();

export function AnalyticsTags({ tags }: { tags: string[] }): null {
  useEffect(() => {
    if (tags.length === 0) return;
    const w = window as Window & { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void };
    w.dataLayer = w.dataLayer ?? [];
    if (!w.gtag) {
      w.gtag = (...args: unknown[]) => {
        w.dataLayer?.push(args);
      };
    }
    for (const id of tags) {
      if (injectedTags.has(id)) continue;
      injectedTags.add(id);
      const el = document.createElement("script");
      el.async = true;
      el.src = `https://www.googletagmanager.com/gtag/js?id=${id}`;
      document.head.appendChild(el);
      w.gtag("js", new Date());
      w.gtag("config", id);
    }
  }, [tags]);
  return null;
}
