// The site's one event helper. Every funnel step AlphaCut records goes through
// recordEvent(): it posts the step to the site's own record (/api/_site/events,
// kept in the Worker's D1) and tells the analytics platforms the same name, so
// the owner's Studio can filter a Clarity recording by what the visitor did
// (task_start, checkout) instead of hunting through whole sessions.
//
// Clarity itself only loads on production (components/site/SiteAnalytics.tsx
// renders the tag from lib/site-config.json analyticsTags); the optional call
// keeps this harmless on the preview and in the build where the tag is absent.

const ROUTE = "/api/_site/events";
const NAME = /^[a-z][a-z0-9_]{1,48}$/;
const VISIT_KEY = "ac_visit";

type Clarity = (command: string, ...args: unknown[]) => void;

/** The visit this tab belongs to, so the route can tell one session's steps from another's. */
function visitId(): string {
  try {
    let id = window.sessionStorage.getItem(VISIT_KEY);
    if (!id) {
      id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      window.sessionStorage.setItem(VISIT_KEY, id);
    }
    return id;
  } catch {
    return "";
  }
}

/**
 * Record one funnel step: Clarity's custom event and the recording's
 * funnel_step tag, then the site's own record. A vendor's failure is never the
 * page's, so nothing here throws into the caller.
 */
export function recordEvent(name: string, props: Record<string, unknown> = {}): void {
  if (typeof window === "undefined" || !NAME.test(name)) return;
  const w = window as unknown as { clarity?: Clarity };
  try { w.clarity?.("event", name); w.clarity?.("set", "funnel_step", name); } catch { /* idem */ }

  const payload = JSON.stringify({
    name,
    path: window.location.pathname || "/",
    props,
    sid: visitId(),
  });
  try {
    if (navigator.sendBeacon?.(ROUTE, new Blob([payload], { type: "application/json" }))) return;
  } catch { /* falls through to fetch */ }
  try {
    // A keepalive fetch whose answer is never read keeps the page busy: cancel its body.
    window
      .fetch(ROUTE, {
        method: "POST",
        body: payload,
        keepalive: true,
        headers: { "content-type": "application/json" },
      })
      .then((response) => response.body?.cancel())
      .catch(() => undefined);
  } catch { /* the page keeps working */ }
}
