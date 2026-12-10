// Shared helpers for AlphaCut's Worker routes: JSON responses, ids, hashing,
// signed keys, rate-limit counters and visitor identity. Everything the other
// backend/ modules use lives here.

export function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });
}

export function errJson(code, message, status, extra = {}) {
  return json({ error: code, message, ...extra }, status);
}

const HEX = "0123456789abcdef";
// Pure encoding: digest bytes to hex, no mutation. sha256Hex and hmacHex are
// deterministic by contract — visitor buckets, session token hashes and
// signed-key signatures are all checked by recomputing them.
function encodeHex(bytes) {
  const a = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return [...a].map((b) => HEX[b >> 4] + HEX[b & 15]).join("");
}

// n random bytes as hex — for ids and one-time secrets only, never digests.
export function hex(n) {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return encodeHex(a);
}

export async function sha256Hex(text) {
  return encodeHex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}

export async function hmacHex(secret, text) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return encodeHex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text)));
}

export function nowIso() {
  return new Date().toISOString();
}

export function dayKey(d = new Date()) {
  return d.toISOString().slice(0, 10);
}

export function monthKey(d = new Date()) {
  return d.toISOString().slice(0, 7);
}

// Read a JSON body. Returns undefined when the body is not parseable JSON of
// a sane size; route handlers answer bad_request in that case.
export async function readJson(request, maxBytes = 1_000_000) {
  const contentType = (request.headers.get("content-type") || "").toLowerCase();
  if (!contentType.includes("application/json")) return undefined;
  const text = await request.text();
  if (text.length > maxBytes) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export function getCookie(request, name) {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(/;\s*/)) {
    const eq = part.indexOf("=");
    if (eq > 0 && part.slice(0, eq) === name) return part.slice(eq + 1);
  }
  return null;
}

export function cookieHeader(name, value, opts = {}) {
  const parts = [`${name}=${value}`, "Path=/", "HttpOnly", "SameSite=Lax"];
  if (opts.maxAge) parts.push(`Max-Age=${opts.maxAge}`);
  if (opts.clear) parts.push("Max-Age=0");
  parts.push("Secure");
  return parts.join("; ");
}

export function clientIp(request) {
  return (
    request.headers.get("cf-connecting-ip") ||
    (request.headers.get("x-forwarded-for") || "").split(",")[0].trim() ||
    "0.0.0.0"
  );
}

export function isPreview(env) {
  return env.SHIPSITE_ENVIRONMENT === "preview";
}

// Previews key per-visitor counters on the QA header when present, never on
// the address alone (owner-accounts, metered routes).
export function qaVisit(request) {
  return request.headers.get("x-shipsite-qa-visit");
}

// A small signing secret this Worker mints once and keeps in D1, so upload
// and download keys can be HMAC-signed without depending on an owner secret.
export async function getSigningSecret(db) {
  const row = await db.prepare("SELECT v FROM site_secrets WHERE k = 'url_signing'").first();
  if (row?.v) return row.v;
  const value = hex(32);
  await db
    .prepare("INSERT OR IGNORE INTO site_secrets (k, v, created_at) VALUES ('url_signing', ?, ?)")
    .bind(value, nowIso())
    .run();
  const again = await db.prepare("SELECT v FROM site_secrets WHERE k = 'url_signing'").first();
  return again?.v ?? value;
}

export async function visitorHash(env, request, db) {
  const qa = isPreview(env) ? qaVisit(request) : null;
  if (qa) return "qa_" + (await sha256Hex(qa)).slice(0, 24);
  const secret = await getSigningSecret(db);
  return "v_" + (await sha256Hex(`${clientIp(request)}|${request.headers.get("user-agent") || ""}|${secret}`)).slice(0, 24);
}

export async function bumpUsage(db, subject, period, credits = 0, jobs = 0) {
  await db
    .prepare(
      `INSERT INTO usage_counters (subject, period, credits_used, jobs_started, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(subject, period) DO UPDATE SET
         credits_used = credits_used + excluded.credits_used,
         jobs_started = jobs_started + excluded.jobs_started,
         updated_at = excluded.updated_at`
    )
    .bind(subject, period, credits, jobs, nowIso())
    .run();
}

export async function usageFor(db, subject, period) {
  const row = await db
    .prepare("SELECT credits_used, jobs_started FROM usage_counters WHERE subject = ? AND period = ?")
    .bind(subject, period)
    .first();
  return { credits_used: row?.credits_used ?? 0, jobs_started: row?.jobs_started ?? 0 };
}

// Signed key URLs: /api/upload/put and /api/file/<key> accept ?exp=&sig= where
// sig = HMAC(secret, "<action>:<key>:<exp>").
export async function signedKeyParams(db, key, ttlSeconds, action) {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const secret = await getSigningSecret(db);
  const sig = await hmacHex(secret, `${action}:${key}:${exp}`);
  return { sig, exp };
}

export async function verifyKeySig(db, key, sig, exp, action) {
  if (!sig || !exp) return false;
  const expNumber = Number(exp);
  if (!Number.isFinite(expNumber) || Math.floor(Date.now() / 1000) > expNumber) return false;
  const secret = await getSigningSecret(db);
  const expected = await hmacHex(secret, `${action}:${key}:${expNumber}`);
  return expected === sig;
}

// Did a browser open this address as a page (a visitor clicking a link) rather
// than a script fetching it? A route that answers a visitor entry point has to
// tell the two apart: a navigation gets a redirect or a page, a fetch gets JSON.
export function isVisitorNavigation(request) {
  const method = (request.method || "GET").toUpperCase();
  if (method !== "GET" && method !== "HEAD") return false;
  const headers = request.headers;
  if ((headers.get("sec-fetch-mode") || "").toLowerCase() === "navigate") return true;
  return (headers.get("accept") || "").includes("text/html");
}

// A redirect target that stays on this origin.
export function sameOriginPath(candidate, fallback = "/") {
  if (typeof candidate !== "string" || !candidate.startsWith("/") || candidate.startsWith("//")) return fallback;
  return candidate;
}
