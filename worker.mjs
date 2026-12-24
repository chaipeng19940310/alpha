import { handleApiRequest } from "./backend/router.mjs";
import { handleShipsiteAuth } from "./lib/shipsite-auth.mjs";
import { handleShipsiteRelay } from "./lib/shipsite-relay.mjs";
import { fulfillStripeEvent } from "./backend/pay.mjs";
import rawSiteConfig from "./lib/site-config.json";

// Routes the site config folds into another URL (routes with redirectTarget:
// /refund-policy/ and /refund/ were duplicate claims of /refunds/'s content
// key). Each answers one permanent 301 to its target, so the old URL and its
// inbound links all end at the one page that keeps the content.
const routeRedirects = new Map();
for (const route of rawSiteConfig.routes ?? []) {
  if (!route.redirectTarget) continue;
  const path = route.path.endsWith("/") ? route.path : `${route.path}/`;
  routeRedirects.set(path, route.redirectTarget);
}

// Matches the keys built above; the caller passes the raw request pathname.
export function routeRedirectTargetFor(pathname) {
  const path = pathname.length > 1 && !pathname.endsWith("/") ? `${pathname}/` : pathname;
  return routeRedirects.get(path) ?? null;
}

// CSP script-src (CSP_SCRIPT_SRC wrangler var):
//   unset / anything else -> no script-src of either kind (the default). The
//                            enforced header still carries base-uri,
//                            object-src, frame-src, frame-ancestors and
//                            form-action on every response.
//   "enforce"             -> script-src joins the enforced header, by an
//                            explicit per-site decision.
// The default used to be Content-Security-Policy-Report-Only with no report
// endpoint: it enforced nothing, reported nowhere, and every browser logged a
// console error about it on every page, which the QA tester reported as the
// site's defect (Mashup Creator run_0a7bd2d5-2e9-infra-qa, 2026-11-14).
// Enforcing by default is not safe yet: the sites' ad and analytics tags load
// scripts the allowlist cannot foresee, and a blocked script is a broken tool
// or lost revenue that nothing on the page reports.
// The enforce allowlist comes from dist/__shipsite/csp.json (written by the
// postbuild generate-csp-manifest.mjs): per-route sha256 hashes for inline
// scripts plus the sanctioned external script hosts, with 'wasm-unsafe-eval'
// and blob: for the in-browser tools (WebAssembly decoders, blob-URL workers
// and audio worklets). A missing manifest or an unmapped route fails open: no
// script-src is sent for that response, with a console note so the gap is
// observable.
const cspManifestCache = new WeakMap();

function loadCspManifest(env, requestUrl) {
  let cached = cspManifestCache.get(env.ASSETS);
  if (!cached) {
    cached = env.ASSETS.fetch(new URL("/__shipsite/csp.json", requestUrl))
      .then(async (response) => {
        if (!response.ok) throw new Error(`status_${response.status}`);
        const manifest = await response.json();
        if (!manifest || typeof manifest !== "object" || typeof manifest.routes !== "object" || manifest.routes === null) {
          throw new Error("malformed_manifest");
        }
        return manifest;
      })
      .catch((error) => {
        console.warn(`csp-manifest-unavailable: withholding script-src (fail-open): ${error?.message ?? error}`);
        return null;
      });
    cspManifestCache.set(env.ASSETS, cached);
  }
  return cached;
}

// Request pathname -> manifest route key. Must stay behavior-identical to
// routeKeyForDistPath in scripts/generate-csp-manifest.mjs.
export function cspRouteKey(pathname) {
  let path = pathname;
  if (path.endsWith("/index.html")) path = path.slice(0, -"/index.html".length);
  else if (path.endsWith(".html")) path = path.slice(0, -".html".length);
  while (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
  return path === "" ? "/" : path;
}

// huggingface.co answers a model download whose Referer is a *.workers.dev
// page with a 404 and no CORS header, while the same request with no Referer,
// or with a custom-domain or pages.dev Referer, gets its CDN redirect and
// Access-Control-Allow-Origin (measured 2026-11-17). Under
// strict-origin-when-cross-origin every preview's on-device model failed to
// load and the tool fell back silently (Mashup Creator HTDemucs). A page on
// workers.dev (previews, dev Workers, a site with no domain yet) therefore
// sends no Referer off its own origin; a site on its own domain keeps the
// default policy, so ad networks, partners' referral reports and API keys
// restricted by referrer still see where the visitor came from. Must stay
// behavior-identical to referrerPolicyFor in worker.backend.mjs.
export function referrerPolicyFor(requestUrl) {
  let host = "";
  try { host = new URL(requestUrl).hostname.toLowerCase(); } catch { /* unparsable: strictest */ return "same-origin"; }
  return host === "workers.dev" || host.endsWith(".workers.dev") ? "same-origin" : "strict-origin-when-cross-origin";
}

// Search hygiene the asset layer leaves out (claude-seo audit of Beat Maker,
// 2026-11-18). Must stay behavior-identical to the same functions in
// worker.backend.mjs.
// - A visitor or crawler on plain http is sent to https once, permanently.
//   HSTS only works after a first https visit, and http answered 200, so
//   every page also existed at a second, insecure URL. Local hosts
//   (wrangler dev, the local stack) keep http.
export function httpsRedirectFor(requestUrl) {
  let url;
  try { url = new URL(requestUrl); } catch { return null; }
  if (url.protocol !== "http:") return null;
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || /^[\d.]+$/.test(host) || host.startsWith("[")) return null;
  url.protocol = "https:";
  return url.toString();
}

// - A page or crawler request is moved with 301. Any other method (a
//   webhook or form POST sent to http) gets 308, because a 301 lets the
//   client resend it as a GET without its body.
export function httpsRedirectStatus(method) {
  return method === "GET" || method === "HEAD" ? 301 : 308;
}

// - The asset layer's trailing-slash redirect (/pricing -> /pricing/) is a
//   307, which says "temporary"; the slash URL is the canonical one for
//   good, so the redirect says so (308 keeps the method like 307 does).
export function permanentRedirectStatus(status) {
  return status === 307 ? 308 : status;
}

// - Next's hashed build output (/_next/static/), and the platform files
//   emit-static-assets.mjs names by their hash (/__shipsite/static/), never
//   change under their name, yet they were served max-age=0, so every page
//   view re-checked every script and stylesheet. Hashed files are cached for
//   a year, on a 304 too, since a revalidation answer replaces the cached
//   headers.
export function cacheControlFor(pathname, status) {
  return (status === 200 || status === 304) && (pathname.startsWith("/_next/static/") || pathname.startsWith("/__shipsite/static/")) ? "public, max-age=31536000, immutable" : null;
}

// Production host hygiene for static public pages. The canonical host is the
// one NEXT_PUBLIC_SITE_URL names; its www twin (or bare form, when the
// canonical is www.) answers a permanent 301 to the canonical host. Every
// other host — the preview, workers.dev, unrelated or internal hosts — is
// left alone, and so is anything that is not a plain static page path:
// API, payment, auth and account routes never redirect, and a URL carrying
// an OAuth or checkout parameter (code, token, state, session_id) is passed
// through untouched, so a sign-in or payment return can never be bent onto
// another origin. Skipped entirely unless the configured site URL is an
// https apex-or-domain with no port and no path (an uncertain or conflicting
// host rule changes nothing rather than guessing).
export function publicHostRedirect(request, env) {
  if (env.SHIPSITE_ENVIRONMENT !== "production" || !["GET", "HEAD"].includes(request.method)) return null;
  const url = new URL(request.url);
  let site;
  try { site = new URL(env.NEXT_PUBLIC_SITE_URL); } catch { return null; }
  if (site.protocol !== "https:" || site.port || site.pathname !== "/" || url.port || url.protocol !== "https:" ||
      !site.hostname.includes(".") || /(?:^|\.)(?:workers\.dev|pages\.dev|localhost)$/.test(site.hostname)) return null;
  const twin = site.hostname.startsWith("www.") ? site.hostname.slice(4) : "www." + site.hostname;
  if (url.hostname !== twin || !/^\/(?:[a-z0-9-]+\/)*[a-z0-9-]*$|^\/(?:robots\.txt|sitemap\.xml)$/i.test(url.pathname) ||
      /\/(?:api|auth|oauth|callback|login|logout|sign-?in|sign-?up|account|billing|checkout|pay|payment|webhook|admin)(?:\/|$)/i.test(url.pathname) ||
      /(?:^|[?&])(?:code|token|state|session_id)=/i.test(url.search)) return null;
  url.hostname = site.hostname;
  return url.href;
}

// Public hashed-CSS retention. Next's hashed stylesheets keep their name for
// the life of one build only; a page cached from the previous build asks for
// a hashed CSS that no longer exists and used to get a bare 404 — the
// stale-HTML → unstyled-page failure seen in run_2873ca24. On production a
// served hashed stylesheet (its own bytes, unchanged) is put into the edge
// cache, and a production 404 for one is answered with that exact cached
// CSS. Preview builds, queries, ranged or authorized requests, and anything
// that is not a public hashed CSS path are passed through untouched; cache
// availability never blocks asset delivery. Runs on the raw ASSETS response,
// before this handler applies its own headers, so the cached copy carries
// the asset's own type and policy and every security header is still applied
// on the way out.
async function retainedStyle(request, response, env, ctx) {
  const url = new URL(request.url);
  if (env.SHIPSITE_ENVIRONMENT !== "production" || request.method !== "GET" || url.search ||
      request.headers.has("Authorization") || request.headers.has("Range") ||
      !/^\/(?:_next\/static\/(?:chunks|css)|__shipsite\/static)\/(?:recipe\.)?[a-z0-9_-]{8,}\.css$/i.test(url.pathname)) return response;
  try {
    const cache = globalThis.caches?.default;
    if (!cache) return response;
    if (response.status === 404) {
      const old = await cache.match(url.href);
      if (old?.status === 200 && old.headers.get("X-Shipsite-Style") === "1" && /^text\/css\b/i.test(old.headers.get("Content-Type"))) return old;
    }
    if (ctx?.waitUntil && response.status === 200 && /^text\/css\b/i.test(response.headers.get("Content-Type")) &&
        !response.headers.has("Set-Cookie") && !/private|no-store/i.test(response.headers.get("Cache-Control"))) {
      const copy = new Response(response.clone().body, { headers: {
        "Content-Type": "text/css; charset=utf-8", "Cache-Control": "public, max-age=2592000, immutable", "X-Shipsite-Style": "1",
      } });
      ctx.waitUntil(cache.put(url.href, copy).catch(() => {}));
    }
  } catch { /* Cache availability never blocks asset delivery. */ }
  return response;
}

export default {
  async fetch(request, env, ctx) {
    const secureUrl = httpsRedirectFor(request.url);
    if (secureUrl) return new Response(null, { status: httpsRedirectStatus(request.method), headers: { Location: secureUrl, "Cache-Control": "public, max-age=3600" } });
    const requestUrl = new URL(request.url);
    if (requestUrl.pathname === "/api" || requestUrl.pathname.startsWith("/api/")) {
      // Platform mounts before the site's own dispatch: the unified sign-in
      // bridge and the Stripe relay receiver answer their own routes (null for
      // everything else), so /api/auth/me, /api/auth/logout and
      // /api/pay/webhook still fall through to handleApiRequest below.
      const authResponse = await handleShipsiteAuth(request, env, { projectId: env.SHIPSITE_PROJECT_ID });
      if (authResponse) return authResponse;
      const relayResponse = await handleShipsiteRelay(request, env, { projectId: env.SHIPSITE_PROJECT_ID, fulfill: (event, e) => fulfillStripeEvent(event, e) });
      if (relayResponse) return relayResponse;
      const apiResponse = await handleApiRequest(request, env, ctx);
      const apiHeaders = new Headers(apiResponse.headers);
      const apiPreview = env.SHIPSITE_ENVIRONMENT === "preview";
      apiHeaders.set("Content-Security-Policy", `base-uri 'self'; object-src 'none'; frame-ancestors ${apiPreview ? "https://shipsite.ai https://www.shipsite.ai" : "'none'"}; form-action 'self' https://accounts.google.com https://connect.stripe.com`);
      apiHeaders.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
      apiHeaders.set("X-Content-Type-Options", "nosniff");
      apiHeaders.set("Referrer-Policy", referrerPolicyFor(request.url));
      apiHeaders.set("Permissions-Policy", "camera=(), microphone=(self), geolocation=()");
      if (apiPreview) apiHeaders.set("X-Robots-Tag", "noindex, nofollow");
      return new Response(apiResponse.body, { status: apiResponse.status, headers: apiHeaders });
    }
    // Config-declared permanent redirects (routeRedirectTargetFor above): a
    // folded-in URL answers one 301 to its replacement, preserving the query,
    // and a preview redirect carries X-Robots-Tag like every preview page.
    const redirectTarget = routeRedirectTargetFor(requestUrl.pathname);
    if (redirectTarget && (request.method === "GET" || request.method === "HEAD")) {
      const target = new URL(redirectTarget, requestUrl);
      target.search = requestUrl.search;
      const redirectHeaders = { Location: target.toString(), "Cache-Control": "public, max-age=3600" };
      if (env.SHIPSITE_ENVIRONMENT === "preview") redirectHeaders["X-Robots-Tag"] = "noindex, nofollow";
      return new Response(null, { status: 301, headers: redirectHeaders });
    }
    // Production only, and only after the config-declared redirects above: a
    // static public page asked on the canonical host's www twin moves to the
    // canonical host. The helper itself skips API, payment, auth, preview and
    // every non-production or uncertain host rule; login, checkout and OAuth
    // return URLs are never redirected.
    const hostRedirect = publicHostRedirect(request, env);
    if (hostRedirect) return new Response(null, { status: 301, headers: { Location: hostRedirect, "Cache-Control": "public, max-age=3600" } });
    // Transport rule slash_redirect: a page asked without its trailing slash
    // answers 308 to the slash form (GET/HEAD, same origin and query). API
    // routes never reach this line, and asset paths carry an extension.
    if (
      (request.method === "GET" || request.method === "HEAD") &&
      requestUrl.pathname.length > 1 &&
      !requestUrl.pathname.endsWith("/") &&
      !/\.[A-Za-z0-9]+$/.test(requestUrl.pathname)
    ) {
      const target = new URL(requestUrl);
      target.pathname = requestUrl.pathname + "/";
      const slashHeaders = { Location: target.toString(), "Cache-Control": "public, max-age=3600" };
      if (env.SHIPSITE_ENVIRONMENT === "preview") slashHeaders["X-Robots-Tag"] = "noindex, nofollow";
      return new Response(null, { status: 308, headers: slashHeaders });
    }
    const response = await retainedStyle(request, await env.ASSETS.fetch(request), env, ctx);
    const headers = new Headers(response.headers);
    const cacheControl = cacheControlFor(new URL(request.url).pathname, response.status);
    if (cacheControl) headers.set("Cache-Control", cacheControl);
    // The assets layer answers a miss (404) with no Content-Type header at
    // all. Paired with the nosniff header this worker always sets, firefox
    // reports any such script/style miss as `blocked due to MIME type ("")
    // mismatch` — which reads like a serving bug and buried a propagation
    // 404 behind a MIME mystery (run_2873ca24-9c0-infra, 2026-08-12). A body
    // without a declared type is served as plain text, so the block message
    // names an honest type and the 404 stays diagnosable as a 404.
    if (!headers.has("Content-Type")) headers.set("Content-Type", "text/plain; charset=utf-8");
    // HTML never survives a deploy in an edge or browser cache: a page
    // cached from the previous build points at that build's hashed asset
    // names, which no longer exist — the visitor gets an unstyled page
    // (the stale-HTML → 404-CSS failure seen in run_2873ca24 and again in
    // this QA round). Hashed static files keep their year-long policy from
    // cacheControlFor; only documents are forced to re-fetch.
    if ((headers.get("Content-Type") ?? "").toLowerCase().includes("text/html")) {
      headers.set("Cache-Control", "no-store");
    }
    const preview = env.SHIPSITE_ENVIRONMENT === "preview";
    headers.set("Content-Security-Policy", `base-uri 'self'; object-src 'none'; font-src 'self' https://fonts.gstatic.com; frame-src 'self' https://www.youtube-nocookie.com; frame-ancestors ${preview ? "https://shipsite.ai https://www.shipsite.ai" : "'none'"}; form-action 'self' https://accounts.google.com https://connect.stripe.com`);
    headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
    headers.set("X-Content-Type-Options", "nosniff");
    if (!preview) headers.set("X-Frame-Options", "DENY");
    else headers.delete("X-Frame-Options");
    headers.set("Referrer-Policy", referrerPolicyFor(request.url));
    headers.set("Permissions-Policy", "camera=(), microphone=(self), geolocation=()");
    if (env.CF_VERSION_METADATA?.id) headers.set("X-Shipsite-Worker-Version", env.CF_VERSION_METADATA.id);
    const enforceScriptSrc = String(env.CSP_SCRIPT_SRC ?? "").toLowerCase() === "enforce";
    if (enforceScriptSrc && (headers.get("Content-Type") ?? "").toLowerCase().includes("text/html")) {
      const manifest = await loadCspManifest(env, request.url);
      // Unknown paths serve the exported 404 page, so its hashes are the
      // right ones for every 404 response regardless of the requested path.
      const routeKey = response.status === 404 ? "/404" : cspRouteKey(new URL(request.url).pathname);
      const hashes = manifest?.routes?.[routeKey];
      if (Array.isArray(hashes)) {
        const hosts = Array.isArray(manifest.hosts) ? manifest.hosts : [];
        const scriptSrc = ["script-src 'self' 'wasm-unsafe-eval' blob:", ...hosts, ...hashes.map((hash) => `'${hash}'`)].join(" ");
        headers.set("Content-Security-Policy", `${headers.get("Content-Security-Policy")}; ${scriptSrc}; worker-src 'self' blob:`);
      } else if (manifest) {
        console.warn(`csp-route-unmapped:${routeKey} — withholding script-src (fail-open)`);
      }
    }
    const status = permanentRedirectStatus(response.status);
    return new Response(response.body, { status, statusText: status === response.status ? response.statusText : "Permanent Redirect", headers });
  },
};
