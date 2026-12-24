// Google sign-in and sessions. The session cookie is shipsite_session and its
// row lives in shipsite_sessions (token_hash = SHA-256 hex of the token) — the
// exact shape the platform's QA uses to sign a test buyer in. This site's own
// OAuth flow writes the same table (plus the contract's sessions table).

import { json, errJson, getCookie, cookieHeader, hex, sha256Hex, nowIso, sameOriginPath, monthKey } from "./util.mjs";

export function googleConfigured(env) {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

export function paymentsConfigured(env) {
  if (env.SHIPSITE_ENVIRONMENT === "preview") return Boolean(env.PAYMENT_TEST_SECRET_KEY);
  return Boolean(env.STRIPE_SECRET_KEY || env.PAYMENT_SECRET_KEY);
}

export function redirect(location, status = 302, extraHeaders = {}) {
  return new Response(null, { status, headers: { Location: location, ...extraHeaders } });
}

export async function authConfig(env) {
  // The contract's one flag, exactly: nothing else in this body.
  return { sign_in_ready: googleConfigured(env) };
}

export async function sessionFromRequest(request, db) {
  const token = getCookie(request, "shipsite_session");
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const row = await db
    .prepare("SELECT id, token_hash, user_sub, user_email, expires_at FROM shipsite_sessions WHERE token_hash = ?")
    .bind(tokenHash)
    .first();
  if (!row) return null;
  if (row.expires_at && row.expires_at <= nowIso()) return null;
  return row;
}

// The session is the truth; the users row is derived. QA's inserted test
// sessions carry a user_sub with no users row, so missing rows are created
// here (period_start NULL so the first monthly grant lands on first use).
export async function userFromRequest(request, db) {
  const session = await sessionFromRequest(request, db);
  if (!session) return { session: null, user: null };
  let user = await db.prepare("SELECT * FROM users WHERE google_sub = ?").bind(session.user_sub).first();
  if (!user && session.user_sub) {
    const id = "u_" + hex(8);
    await db
      .prepare(
        `INSERT INTO users (id, google_sub, email, name, plan, period_start, signup_granted, created_at, updated_at)
         VALUES (?, ?, ?, NULL, 'free', NULL, 0, ?, ?)
         ON CONFLICT(google_sub) DO NOTHING`
      )
      .bind(id, session.user_sub, session.user_email || "unknown@example.com", nowIso(), nowIso())
      .run();
    user = await db.prepare("SELECT * FROM users WHERE google_sub = ?").bind(session.user_sub).first();
  }
  return { session, user: user ?? null };
}

// GET /api/auth/config
export async function handleConfig(request, env) {
  return json(await authConfig(env));
}

// GET /api/auth/me — the contract envelope: signedIn + user{email,name,
// picture} + plan + subscription; 401 {"signedIn":false} with no unexpired
// session.
export async function handleMe(request, env, db) {
  const { session, user } = await userFromRequest(request, db);
  if (!session) return json({ signedIn: false }, 401);
  return json({
    signedIn: true,
    user: {
      email: session.user_email ?? user?.email ?? null,
      name: user?.name ?? null,
      picture: user?.picture ?? null,
    },
    plan: user?.plan ?? "free",
    subscription: Boolean(user?.subscription_id),
  });
}

// Where a sign-in that cannot finish sends the visitor: back to pricing with
// its reason when it started from checkout (the retry lives there), otherwise
// home with the reason the home page already explains.
function intentBack(url, returnTo, reason) {
  if (typeof returnTo === "string" && returnTo.startsWith("/api/pay/checkout")) {
    const target = new URL("/pricing/", url.origin);
    target.searchParams.set("checkout", reason);
    const plan = new URL(returnTo, url.origin).searchParams.get("plan");
    if (plan) target.searchParams.set("plan", plan.replace(/-/g, "_"));
    return target.toString();
  }
  const target = new URL("/", url.origin);
  target.searchParams.set("sign_in", reason);
  return target.toString();
}

// GET /api/auth/google/start?return=/account/
export async function handleGoogleStart(request, env) {
  const url = new URL(request.url);
  const returnTo = sameOriginPath(url.searchParams.get("return"), "/account/");
  if (!googleConfigured(env)) {
    // Sign-in is not connected yet: a browser visit comes back with the reason
    // — to pricing when it started from checkout; a script (no HTML accept)
    // gets the contract's 409 JSON.
    if ((request.headers.get("accept") || "").includes("text/html")) {
      return redirect(intentBack(url, returnTo, "google_auth_not_configured"));
    }
    return errJson("google_auth_not_configured", "Google sign-in is not connected on this deployment yet.", 409);
  }
  const state = hex(16);
  const packed = btoa(JSON.stringify([state, returnTo]));
  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
  authUrl.searchParams.set("redirect_uri", `${url.origin}/api/auth/google/callback`);
  authUrl.searchParams.set("scope", "openid email profile");
  // The return path rides in the state too: if the state cookie is lost
  // (mobile browsers prune cookies aggressively), the callback still sends
  // the visitor back to what they were doing — checkout, not home.
  authUrl.searchParams.set("state", `${state}.${btoa(returnTo)}`);
  authUrl.searchParams.set("prompt", "select_account");
  return redirect(authUrl.toString(), 302, {
    "Set-Cookie": cookieHeader("ac_oauth_state", packed, { maxAge: 600 }),
  });
}

// GET /api/auth/google/callback?code=&state=
export async function handleGoogleCallback(request, env, db) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const packed = getCookie(request, "ac_oauth_state");
  const clearState = { "Set-Cookie": cookieHeader("ac_oauth_state", "", { clear: true }) };
  let packedState = null;
  let returnTo = "/account/";
  try {
    const [pState, pReturn] = JSON.parse(atob(packed ?? ""));
    packedState = pState;
    returnTo = sameOriginPath(pReturn, "/account/");
  } catch {
    // No state cookie (mobile browsers prune them): the state the provider
    // echoes back below still carries the return path, so do not fail here.
  }
  const fail = (reason) => redirect(intentBack(url, returnTo, reason), 302, clearState);
  if (!googleConfigured(env)) return fail("google_auth_not_configured");
  // Prefer the state the provider echoes back; the cookie is the fallback.
  const stateMatch = /^([0-9a-f]{16})\.(.+)$/.exec(state ?? "");
  if (stateMatch) {
    packedState = stateMatch[1];
    try {
      returnTo = sameOriginPath(atob(stateMatch[2]), returnTo);
    } catch {
      /* keep the cookie's returnTo */
    }
  }
  if (!code || !state || state.split(".")[0] !== packedState) return fail("sign_in_failed");

  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: `${url.origin}/api/auth/google/callback`,
      grant_type: "authorization_code",
    }),
  });
  if (!tokenResponse.ok) return fail("sign_in_failed");
  const tokens = await tokenResponse.json();
  const userinfoResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
  });
  if (!userinfoResponse.ok) return fail("sign_in_failed");
  const info = await userinfoResponse.json();

  await db
    .prepare(
      `INSERT INTO users (id, google_sub, email, name, plan, period_start, signup_granted, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'free', NULL, 0, ?, ?)
       ON CONFLICT(google_sub) DO NOTHING`
    )
    .bind("u_" + hex(8), info.sub, info.email, info.name ?? null, nowIso(), nowIso())
    .run();
  const user = await db.prepare("SELECT * FROM users WHERE google_sub = ?").bind(info.sub).first();

  const token = hex(24);
  const tokenHash = await sha256Hex(token);
  const sessionId = "s_" + hex(8);
  const expiresAt = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
  await db.batch([
    db
      .prepare("INSERT INTO shipsite_sessions (id, token_hash, user_sub, user_email, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(sessionId, tokenHash, info.sub, info.email, expiresAt, nowIso()),
    db
      .prepare("INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)")
      .bind(sessionId, user?.id ?? null, tokenHash, expiresAt, nowIso()),
  ]);

  return redirect(returnTo, 302, {
    "Set-Cookie": cookieHeader("shipsite_session", token, { maxAge: 30 * 24 * 3600 }),
  });
}

// POST /api/auth/logout (also accepts GET for a plain link)
export async function handleLogout(request, env, db) {
  const url = new URL(request.url);
  const token = getCookie(request, "shipsite_session");
  if (token) {
    const tokenHash = await sha256Hex(token);
    await db.batch([
      db.prepare("DELETE FROM shipsite_sessions WHERE token_hash = ?").bind(tokenHash),
      db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash),
    ]);
  }
  // Both cookies the session used are cleared: the token cookie and the
  // platform bridge's signed-in hint. A browser navigation gets a 303 back
  // to the site (or the same-origin return path); a fetch gets JSON. A
  // logout may arrive as a form POST, so navigation is decided by the
  // fetch-metadata/Accept headers, not the method.
  const headers = new Headers();
  headers.append("Set-Cookie", cookieHeader("shipsite_session", "", { clear: true }));
  headers.append("Set-Cookie", cookieHeader("shipsite_session_hint", "", { clear: true }));
  const browserNavigation =
    (request.headers.get("sec-fetch-mode") || "").toLowerCase() === "navigate" ||
    (request.headers.get("accept") || "").includes("text/html");
  if (browserNavigation) {
    headers.set("Location", sameOriginPath(url.searchParams.get("return"), "/"));
    return new Response(null, { status: 303, headers });
  }
  headers.set("Content-Type", "application/json");
  return new Response(JSON.stringify({ signedOut: true }), { status: 200, headers });
}

export { monthKey };
