"use client";

// Where the site's own funnel starts: a page view on every page, and the step
// the visitor takes when they pick a paid plan. The tool's own steps
// (task_start, task_complete, export) are recorded where they happen, in
// components/native/CutoutTool.tsx, through the same lib/site-events helper.

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { recordEvent } from "@/lib/site-events";

export function SiteMeasurement() {
  const path = usePathname() || "/";
  const lastPath = useRef<string | null>(null);

  useEffect(() => {
    if (lastPath.current === path) return;
    let entrance = lastPath.current === null;
    lastPath.current = path;
    try {
      entrance = !window.sessionStorage.getItem("ac_page_view");
      window.sessionStorage.setItem("ac_page_view", "1");
    } catch { /* report the first view of this document if storage is unavailable */ }

    let host = "";
    try {
      host = document.referrer ? new URL(document.referrer).hostname : "";
    } catch {
      host = "";
    }
    recordEvent("page_view", { ...(entrance ? { entrance: true } : {}), ...(host ? { referrer: host } : {}) });
  }, [path]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target as Element | null;
      const plan = target?.closest?.("[data-shipsite-checkout]");
      if (plan) recordEvent("checkout", { tier: plan.getAttribute("data-product") ?? "" });
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  return null;
}
