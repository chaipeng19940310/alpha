"use client";

import { useEffect } from "react";

// The site's one event helper. Aggregate measurement mode: anonymous counts,
// no sid, nothing kept in the browser between visits. Events go to
// window.__shipsiteEvents and to the site's own Worker route.

declare global {
  interface Window {
    __shipsiteEvents?: { name: string; path: string; at: string; props?: Record<string, unknown> }[];
    // Loaded by components/site/AnalyticsTags.tsx from analyticsTags.clarity (production only).
    clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
  }
}

export function track(name: string, props?: Record<string, unknown>): void {
  if (typeof window === "undefined") return;
  const path = window.location.pathname;
  const at = new Date().toISOString();
  (window.__shipsiteEvents ??= []).push({ name, path, at, props });
  // Microsoft Clarity: the event name is what Studio finds a recording by, and
  // the funnel step tags the same recording with the step the visitor reached.
  // It is the tag's API on window (loaded only on production), never our own.
  // Called through the property without optional chaining, so the shipped
  // script carries the literal clarity("event", …) call the live-site read
  // looks for; the typeof guard keeps a page without the tag harmless.
  try {
    if (typeof window.clarity === "function") {
      window.clarity("event", name);
      window.clarity("set", "funnel_step", name);
    }
  } catch {
    // measurement must never break the tool
  }
  try {
    const body = JSON.stringify({ name, path, props: props ?? {} });
    navigator.sendBeacon?.("/api/_site/events", new Blob([body], { type: "application/json" }));
  } catch {
    // measurement must never break the tool
  }
}

export function PageTelemetry(): null {
  useEffect(() => {
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    const isReload = nav?.type === "reload";
    let external = true;
    try {
      const ref = document.referrer;
      external = !ref || new URL(ref).host !== window.location.host;
    } catch {
      external = true;
    }
    track("page_view", { entrance: external && !isReload });
    // Funnel marking: a click on any element carrying data-shipsite-cta is
    // recorded here as cta_click with its moment and offer_id. This is the
    // one recorder — components never call track("cta_click") themselves,
    // so a click can never fire the event twice.
    const onCtaClick = (ev: MouseEvent): void => {
      const target = ev.target instanceof Element ? ev.target : null;
      const cta = target?.closest("[data-shipsite-cta]");
      if (!cta) return;
      track("cta_click", {
        moment: cta.getAttribute("data-shipsite-moment") ?? undefined,
        offer_id: cta.getAttribute("data-shipsite-offer") ?? undefined,
      });
    };
    document.addEventListener("click", onCtaClick, true);
    return () => document.removeEventListener("click", onCtaClick, true);
  }, []);
  return null;
}

