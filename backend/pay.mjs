// /api/pay/*: the plan facts endpoint (every tier's limits, exactly as the
// pricing contract sells them), checkout, the return hop, the billing portal
// and the payment webhook. Checkout, portal and webhook carry their real
// Stripe implementation but answer payments_not_set_up until the owner adds
// the payment platform's keys — the pages then honestly show plans as
// coming soon instead of offering a buy that stops on a missing account.

import { json, errJson, nowIso, monthKey, hmacHex, visitorHash, usageFor, dayKey } from "./util.mjs";
import { JOB_COSTS, PLANS, PAID_JOB_ENTITLEMENTS, PACK_ENTITLEMENTS, checkoutIdOf, ENTITLEMENT_CREDITS } from "./tiers.mjs";
import { userFromRequest, googleConfigured, paymentsConfigured, redirect } from "./auth.mjs";
import { balanceFor, ledgerEntry, ensureGrants } from "./credits.mjs";
import { writeEvent } from "./contact_events.mjs";

const STRIPE_API = "https://api.stripe.com/v1";
const JOBS = ["image_background_removal", "image_object_removal", "video_background_removal", "video_object_removal"];

// The environment decides the key, never which key happens to be bound: the
// preview (SHIPSITE_ENVIRONMENT=preview) charges test buyers with the test
// key only, and production always charges with the live key.
function stripeSecret(env) {
  if (env.SHIPSITE_ENVIRONMENT === "preview") {
    return env.PAYMENT_TEST_SECRET_KEY || null;
  }
  return env.PAYMENT_SECRET_KEY || env.STRIPE_SECRET_KEY || null;
}

// STRIPE_PRICE_<TIER> vars hold the price ids the setup script created in
// this environment (test ids on the preview, live ids on production), each
// tagged shipsite_project_id + shipsite_tier_id, so the amount a visitor is
// charged is exactly the pricing contract's price object. A price change is
// a new price, never an edit.
function stripePriceId(env, plan) {
  const value = env[`STRIPE_PRICE_${plan.toUpperCase()}`];
  return typeof value === "string" && value.startsWith("price_") ? value : null;
}

function endOfMonthIso() {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)).toISOString();
}

// Plans are keyed by the pricing contract's checkout ids (starter-annual,
// pass-500); each tier's limits carry the entitlements it sells, built from
// the same JOB_COSTS table the tool pages quote from (tiers.mjs), so the
// plan answer, the pricing page and the checkout cannot drift.
function plansCatalog() {
  const out = {};
  for (const [id, tier] of Object.entries(PLANS)) {
    const cid = checkoutIdOf(id);
    const entitled =
      id === "pack" ? PACK_ENTITLEMENTS : id === "free" ? {} : PAID_JOB_ENTITLEMENTS;
    out[cid] = {
      label: tier.label,
      price_usd: tier.price_usd,
      billing_period: id.endsWith("_annual") ? "year" : tier.credits ? null : "month",
      credits_per_month: tier.credits_per_month ?? null,
      credits: tier.credits ?? null,
      valid_days: tier.valid_days ?? null,
      intro_first_month_usd: tier.intro_first_month_usd ?? null,
      monthly_equivalent_usd: tier.monthly_equivalent_usd ?? null,
      most_popular: tier.most_popular ?? false,
      checkout_url: id === "free" ? null : "/api/pay/checkout?plan=" + cid,
      limits: {
        credits_per_month: tier.credits_per_month ?? null,
        credits: tier.credits ?? null,
        signup_credits: tier.signup_credits ?? null,
        jobs: JOBS,
        max_file_mb: 200,
        watermark_free_export: true,
        ...(Object.keys(entitled).length
          ? {
              ...entitled,
              ...ENTITLEMENT_CREDITS,
              ...Object.fromEntries(Object.entries(entitled).map(([k, v]) => [`${k}_rate`, v])),
            }
          : {}),
      },
    };
  }
  return out;
}

export async function handlePlan(request, env, db) {
  const url = new URL(request.url);
  const sessionId = url.searchParams.get("session_id");
  if (sessionId) return sessionPurchase(db, sessionId, env);
  const { session, user: sessionUser } = await userFromRequest(request, db);
  let creditsBalance = null;
  let plan = sessionUser?.plan ?? null;
  if (sessionUser) {
    creditsBalance = await ensureGrants(db, sessionUser);
    plan = (await db.prepare("SELECT plan FROM users WHERE id = ?").bind(sessionUser.id).first())?.plan ?? "free";
  }
  const paid = Boolean(plan && plan !== "free");
  // The anonymous daily allowance (parity T1): what is left of the one
  // free credit for this visitor today; null once signed in.
  const anonUsed = sessionUser ? null : await usageFor(db, await visitorHash(env, request, db), dayKey());
  return json({
    paid,
    plan: paid ? plan : null,
    tier: plan ?? null,
    limits: {
      free: { credits_per_month: PLANS.free.credits_per_month, signup_credits: PLANS.free.signup_credits },
      jobs: JOBS,
      max_file_mb: 200,
      results_kept_hours: 24,
    },
    anonymous_remaining_today: sessionUser ? null : Math.max(0, 1 - (anonUsed?.credits_used ?? 0)),
    credits_balance: creditsBalance,
    period_reset_at: endOfMonthIso(),
    costs: JOB_COSTS,
    plans: plansCatalog(),
    offers: [],
    sign_in_ready: googleConfigured(env),
    payments_ready: paymentsConfigured(env),
  });
}

// handleStatus: the site-facts endpoint the platform's checks read (whether
// the key the checkout charges with is bound, its mode, the project id and
// each tier's price id).
const TIER_PRICE_VARS = Object.fromEntries(
  Object.keys(PLANS)
    .filter((p) => p !== "free")
    .map((p) => [p, `STRIPE_PRICE_${p.toUpperCase()}`]),
);

export async function handleStatus(request, env) {
  const key = stripeSecret(env) ?? "";
  const mode = env.SHIPSITE_ENVIRONMENT === "preview" ? "test" : key.startsWith("sk_live_") || key.startsWith("rk_live_") ? "live" : "test";
  const products = {};
  for (const [tier, priceVar] of Object.entries(TIER_PRICE_VARS)) {
    const id = env[priceVar];
    if (id) products[checkoutIdOf(tier)] = id;
  }
  return json({ keysBound: Boolean(key), mode, project: env.SHIPSITE_PROJECT_ID ?? null, products });
}

// sessionPurchase: was the purchase this checkout session made ever granted,
// and what became of it — active / refunded / canceled / pending + paid.
export async function sessionPurchase(db, sessionId, env) {
  if (!/^cs_(test|live)_/.test(sessionId)) {
    return json({ error: "bad_request", message: "session_id must be a checkout session id" }, 400);
  }
  const row = await db
    .prepare("SELECT user_id, reason, delta, created_at FROM credit_ledger WHERE json_extract(COALESCE(meta, '{}'), '$.session_id') = ? AND reason IN ('purchase', 'monthly_renewal') ORDER BY created_at ASC LIMIT 1")
    .bind(sessionId)
    .first();
  if (row) {
    const user = await db.prepare("SELECT plan, pass_until, subscription_id FROM users WHERE id = ?").bind(row.user_id).first();
    const tierId = row.reason === "purchase" && row.delta > 0 ? planFromLedger(sessionId, db) : null;
    let status = "active";
    if (user) {
      if (user.plan && user.plan !== "free" && (user.subscription_id || user.pass_until)) {
        if (user.pass_until && new Date(user.pass_until) < new Date()) status = "canceled";
        else if (!user.subscription_id && user.pass_until === null) status = "canceled";
        else status = "active";
      } else if (!user.plan || user.plan === "free") status = "canceled";
      else status = "active";
    }
    const paid = await stripePaid(db, sessionId, env);
    return json({ status, plan: tierId ?? user?.plan ?? null, paid: paid === null ? true : paid });
  }
  // Never granted here: ask Stripe whether the visitor actually paid.
  const paid = await stripePaid(db, sessionId, env);
  if (paid === null) return json({ status: "pending", plan: null, paid: false });
  return json({ status: "pending", plan: null, paid });
}

// planFromLedger: the tier recorded with the same session's purchase entry.
async function planFromLedger(sessionId, db) {
  const row = await db
    .prepare("SELECT json_extract(COALESCE(meta, '{}'), '$.plan') AS plan FROM credit_ledger WHERE json_extract(COALESCE(meta, '{}'), '$.session_id') = ? AND reason = 'purchase' ORDER BY created_at ASC LIMIT 1")
    .bind(sessionId)
    .first();
  return row?.plan ?? null;
}

// stripePaid: true when Stripe holds a paid checkout session for this id,
// false when the session exists and is unpaid, null when it cannot be read.
async function stripePaid(db, sessionId, env) {
  const key = stripeSecret(env);
  if (!key) return null;
  try {
    const res = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, {
      headers: { Authorization: `Bearer ${key}` },
    });
    if (!res.ok) return null;
    const cs = await res.json();
    return cs.payment_status === "paid";
  } catch {
    return null;
  }
}

export async function handleCheckout(request, env, db) {
  const url = new URL(request.url);
  const wantsHtml = (request.headers.get("accept") || "").includes("text/html");
  // Contract ids are hyphenated (starter-annual, pass-500); this site's tier
  // ids are the same words with underscores. Accept either spelling.
  const requested = url.searchParams.get("plan") ?? "";
  const plan = requested === "pro-year" ? "pro_annual" : requested.replace(/-/g, "_");
  if (!Object.hasOwn(PLANS, plan) || plan === "free") {
    if (wantsHtml) return redirect("/pricing/?checkout=unknown_plan");
    return errJson("unknown_plan", `Unknown plan. Valid plans: ${Object.keys(PLANS).filter((p) => p !== "free").join(", ")}.`, 400);
  }
  const attribution = new URLSearchParams();
  const validators = {
    offer: /^[a-z0-9][a-z0-9_.-]{0,39}$/,
    variant: /^[a-z0-9][a-z0-9_.-]{0,39}$/,
    moment: /^(wait|limit|result|export|return|page)$/,
    sfr: /^[a-f0-9]{16}$/i,
  };
  for (const [key, pattern] of Object.entries(validators)) {
    const value = url.searchParams.get(key);
    if (value && pattern.test(value)) attribution.set(key, value);
  }
  const { session, user } = await userFromRequest(request, db);
  if (!session) {
    // The browser is sent to sign in first; the checkout continues after.
    if (wantsHtml) {
      // First hop is always the sign-in start route: it decides between the
      // Google hand-off and the not-configured bounce, and returns here.
      const continuation = new URLSearchParams({ plan });
      for (const [key, value] of attribution) continuation.set(key, value);
      return redirect(`/api/auth/google/start?return=${encodeURIComponent(`/api/pay/checkout?${continuation}`)}`);
    }
    return errJson("sign_in_required", "Sign in to buy a plan.", 401);
  }
  if (!paymentsConfigured(env)) {
    if (wantsHtml) return redirect("/pricing/?checkout=coming_soon");
    return errJson("payments_not_set_up", "Checkout is not connected yet — the site owner finishes this step. Nothing was charged.", 503);
  }
  const tier = PLANS[plan];
  const mode = tier.credits_per_month ? "subscription" : "payment";
  const params = new URLSearchParams();
  params.set("mode", mode);
  params.set("success_url", `${url.origin}/api/pay/return?session_id={CHECKOUT_SESSION_ID}`);
  // The plan rides on the cancel hop so the pricing page can say what stopped
  // and offer the same plan's checkout again.
  params.set("cancel_url", `${url.origin}/pricing/?checkout=cancelled&plan=${plan}`);
  params.set("client_reference_id", user.id);
  if (session.user_email) params.set("customer_email", session.user_email);
  params.set("line_items[0][quantity]", "1");
  const priceId = stripePriceId(env, plan);
  if (priceId) {
    params.set("line_items[0][price]", priceId);
  } else {
    params.set("line_items[0][price_data][currency]", "usd");
    params.set("line_items[0][price_data][product_data][name]", `AlphaCut ${tier.label}`);
    params.set("line_items[0][price_data][unit_amount]", String(Math.round(tier.price_usd * 100)));
    if (mode === "subscription") {
      params.set("line_items[0][price_data][recurring][interval]", plan.endsWith("_annual") ? "year" : "month");
    }
  }
  // Session-level metadata is what checkout.session.completed reads; without
  // it a subscription purchase records the event but never activates the plan.
  params.set("metadata[user_id]", user.id);
  params.set("metadata[plan]", plan);
  params.set("metadata[shipsite_project_id]", env.SHIPSITE_PROJECT_ID);
  // Opaque merchant reference minted before the redirect and saved with the
  // checkout binding below; the webhook's analytics events carry the same
  // provider-order digest, while this id names the site's own order row.
  const orderId = `ord_${nowIso().slice(0, 10).replaceAll("-", "")}_${Math.random().toString(36).slice(2, 10)}`;
  params.set("metadata[order_id]", orderId);
  params.set("metadata[shipsite_tier_id]", plan);
  params.set("payment_intent_data[metadata][shipsite_project_id]", env.SHIPSITE_PROJECT_ID);
  params.set("payment_intent_data[metadata][order_id]", orderId);
  params.set("payment_intent_data[metadata][shipsite_tier_id]", plan);
  if (mode === "subscription") {
    params.set("subscription_data[metadata][user_id]", user.id);
    params.set("subscription_data[metadata][plan]", plan);
    params.set("subscription_data[metadata][shipsite_project_id]", env.SHIPSITE_PROJECT_ID);
    params.set("subscription_data[metadata][order_id]", orderId);
    params.set("subscription_data[metadata][shipsite_tier_id]", plan);
    // The $1.49 first month is a first-time customer coupon applied here once
    // setup saves its Stripe coupon id in STRIPE_INTRO_COUPON_ID.
    if (tier.intro_first_month_usd && env.STRIPE_INTRO_COUPON_ID && (user.plan ?? "free") === "free") {
      // The intro is a first-time-customer promotion code (promo_…, Stripe's
      // restrictions.first_time_transaction); a plain coupon id also works if
      // setup ever provides one.
      const intro = env.STRIPE_INTRO_COUPON_ID;
      if (intro.startsWith("promo_")) params.set("discounts[0][promotion_code]", intro);
      else params.set("discounts[0][coupon]", intro);
    }
  }
  const props = { plan_id: plan };
  params.set("metadata[shipsite_plan]", plan);
  for (const [query, metadata, prop] of [
    ["offer", "offer", "offer_id"], ["variant", "variant", "variant"],
    ["moment", "moment", "moment"], ["sfr", "ref", "ref"],
  ]) {
    const value = attribution.get(query);
    if (!value) continue;
    params.set(`metadata[shipsite_${metadata}]`, value);
    props[prop] = value;
  }
  const response = await fetch(`${STRIPE_API}/checkout/sessions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${stripeSecret(env)}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: params.toString(),
  }).catch(() => null);
  const data = await response?.json().catch(() => null);
  if (!response?.ok || typeof data?.id !== "string" || !/^cs_[a-zA-Z0-9_]+$/.test(data.id) || typeof data.url !== "string" || !URL.canParse(data.url) || new URL(data.url).protocol !== "https:") {
    await writeEvent(db, "task_error", "/api/pay/checkout", { where: "checkout", plan, error: String(data?.error?.code ?? response?.status ?? "provider_unavailable") });
    if (wantsHtml) return redirect("/pricing/?checkout=unavailable");
    return errJson("checkout_failed", "Checkout could not start — try again.", 502);
  }
  const binding = { project: env.SHIPSITE_PROJECT_ID, user: user.id, plan, cents: Math.round(tier.price_usd * 100), props };
  await db.prepare("INSERT OR IGNORE INTO site_secrets (k,v,created_at) VALUES (?,?,?)")
    .bind(`stripe:${data.id}`, JSON.stringify(binding), nowIso()).run();
  const version = data.id.startsWith('cs_live_') && env.SHIPSITE_ENVIRONMENT === 'production'
    ? env.SHIPSITE_EVENT_VERSION : undefined;
  await stripeEvent(db, "checkout_started", data.id, {
    ...props, tier: plan, ...(version ? { site_version_id: version } : {})
  });
  return redirect(data.url, 303);
}

export async function handlePayReturn(request, env, db) {
  const url = new URL(request.url);
  const target = new URL("/account/", url.origin);
  const sessionId = url.searchParams.get("session_id");
  if (!sessionId) {
    target.searchParams.set("payment", "error");
    return redirect(target.toString());
  }
  // The return hop verifies the session with the provider before anything is
  // granted: in test mode (the preview) no webhook is registered, so this is
  // the path that grants; in production the webhook already granted and the
  // session-id dedupe in activatePurchase keeps the return from granting
  // again. An unpaid or cancelled session is reported as such, never as
  // success.
  if (!paymentsConfigured(env)) {
    target.searchParams.set("payment", "error");
    return redirect(target.toString());
  }
  const response = await fetch(`${STRIPE_API}/checkout/sessions/${encodeURIComponent(sessionId)}`, {
    headers: { Authorization: `Bearer ${stripeSecret(env)}` },
  });
  const session = await response.json().catch(() => null);
  if (!response.ok || !session || session.status !== "complete" || session.payment_status !== "paid") {
    target.searchParams.set("payment", session && session.payment_status === "unpaid" ? "pending" : "error");
    return redirect(target.toString());
  }
  const plan = session.metadata?.plan;
  const userId = session.client_reference_id ?? session.metadata?.user_id;
  const user = userId ? await db.prepare("SELECT * FROM users WHERE id = ?").bind(userId).first() : null;
  let granted = false;
  if (user && plan && PLANS[plan]) {
    await activatePurchase(db, user, plan, session);
    granted = true;
  }
  target.searchParams.set("payment", granted ? "success" : "error");
  return redirect(target.toString());
}

async function stripeEvent(db, name, sessionId, props, identity = sessionId) {
  if (!sessionId || typeof sessionId !== 'string') return;
  const digest = async value => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
  const order_id = btoa(String.fromCharCode(...await digest(sessionId))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  const key = Array.from((await digest(`${name}:${identity}`)).slice(0, 8), byte => byte.toString(16).padStart(2, '0')).join('');
  const path = name === 'checkout_started' ? '/api/pay/checkout' : '/api/pay/webhook';
  await writeEvent(db, name, path, { ...props, provider: 'stripe', order_id }, null, key);
}

async function activatePurchase(db, user, plan, checkoutSession) {
  // One grant per checkout session, whichever path reaches here first (the
  // production webhook or the verified return hop).
  const csId = typeof checkoutSession.id === "string" ? checkoutSession.id : null;
  if (csId) {
    const seen = await db
      .prepare("SELECT id FROM credit_ledger WHERE json_extract(COALESCE(meta, '{}'), '$.session_id') = ?")
      .bind(csId)
      .first();
    if (seen) return;
  }
  const tier = PLANS[plan];
  const now = nowIso();
  const customerId = typeof checkoutSession.customer === "string" ? checkoutSession.customer : null;
  if (plan === "pack") {
    // The pack's 4 cloud uses never expire: no expiry rides on the ledger row,
    // so balanceFor counts them for as long as the account exists.
    await ledgerEntry(db, { userId: user.id, delta: tier.credits, reason: "purchase", meta: csId ? { plan, session_id: csId } : { plan } });
    await db.prepare("UPDATE users SET customer_id = ?, updated_at = ? WHERE id = ?")
      .bind(customerId, now, user.id).run();
    return;
  }
  await ledgerEntry(db, { userId: user.id, delta: tier.credits_per_month, reason: "monthly_renewal", meta: csId ? { session_id: csId } : null });
  await db.prepare("UPDATE users SET plan = ?, period_start = ?, subscription_id = ?, customer_id = ?, updated_at = ? WHERE id = ?")
    .bind(plan, monthKey(), typeof checkoutSession.subscription === "string" ? checkoutSession.subscription : null, customerId, now, user.id).run();
}

// Shared fulfillment for a Stripe event the caller has ALREADY verified (the
// direct /api/pay/webhook signature check below, or the platform relay
// receiver /api/pay/relay). No Stripe-Signature or OWNER_RELAY_SECRET check
// lives here. Returns {received:true} only after its DB writes commit, and
// throws on failure so the caller refuses the delivery (the provider retries;
// the relay answers 5xx). Dedupe is by Stripe event id — both entrances share
// the shipsite_relay_events receipt table — and by business effect (one grant
// per checkout session in activatePurchase, one analytics row per
// stripeEvent/writeEvent key), so a redelivery or a second entrance cannot
// grant twice.
export async function fulfillStripeEvent(event, env) {
  const db = env?.DB;
  if (!db) throw new Error("fulfill_db_missing");
  const eventId = typeof event?.id === "string" && /^evt_[A-Za-z0-9]+$/.test(event.id) ? event.id : null;
  if (eventId) {
    await db.prepare(`CREATE TABLE IF NOT EXISTS shipsite_relay_events (
      event_id TEXT PRIMARY KEY,
      event_type TEXT NOT NULL,
      processed_at_ms INTEGER NOT NULL
    )`).run();
    const seen = await db.prepare("SELECT event_id FROM shipsite_relay_events WHERE event_id = ?").bind(eventId).first();
    if (seen) return { received: true, duplicate: true };
  }
  switch (event.type) {
    case "checkout.session.async_payment_succeeded":
    case "checkout.session.completed": {
      const cs = event.data?.object ?? {};
      if (!cs.id || cs.payment_status !== "paid" || cs.currency !== "usd") break;
      const row = await db.prepare("SELECT v FROM site_secrets WHERE k = ?").bind(`stripe:${cs.id}`).first();
      if (!row) break;
      const saved = JSON.parse(row.v);
      const { plan, project } = saved;
      if (!project || project !== env.SHIPSITE_PROJECT_ID || cs.metadata?.shipsite_project_id !== project ||
          cs.metadata?.plan !== plan || saved.user !== cs.client_reference_id || saved.cents !== cs.amount_total) break;
      const user = await db.prepare("SELECT * FROM users WHERE id = ?").bind(saved.user).first();
      if (!user) break;
      await activatePurchase(db, user, plan, cs);
      const details = { ...saved.props, tier: plan, plan, amount_usd: cs.amount_total / 100 };
      await stripeEvent(db, "checkout_completed", cs.id, details);
      await stripeEvent(db, "purchase", cs.id, details);
      break;
    }
    case "invoice.paid": {
      const invoice = event.data?.object ?? {};
      const subscriptionId = typeof invoice.subscription === "string" ? invoice.subscription : null;
      if (subscriptionId) {
        const user = await db.prepare("SELECT * FROM users WHERE subscription_id = ?").bind(subscriptionId).first();
        if (user && PLANS[user.plan]?.credits_per_month) {
          await ledgerEntry(db, { userId: user.id, delta: PLANS[user.plan].credits_per_month, reason: "monthly_renewal" });
          await db.prepare("UPDATE users SET period_start = ?, updated_at = ? WHERE id = ?").bind(monthKey(), nowIso(), user.id).run();
        }
      }
      break;
    }
    case "customer.subscription.deleted": {
      const sub = event.data?.object ?? {};
      if (typeof sub.id === "string") {
        await db.prepare("UPDATE users SET plan = 'free', subscription_id = NULL, updated_at = ? WHERE subscription_id = ?").bind(nowIso(), sub.id).run();
      }
      break;
    }
    case "charge.refunded": {
      const charge = event.data?.object ?? {};
      const amountUsd = typeof charge.amount_refunded === "number" ? charge.amount_refunded / 100 : null;
      const refundId = Array.isArray(charge.refunds?.data)
        ? charge.refunds.data.map((r) => (typeof r?.id === "string" ? r.id : null)).filter(Boolean).at(-1) ?? null
        : null;
      // Same order_id digest and provider tag as checkout_started; the
      // idempotency key rides on the refund id, so a redelivered refund event
      // records once while two refunds of one charge record twice.
      await stripeEvent(db, "refund", charge.id ?? null, { amount_usd: amountUsd, refund_id: refundId }, refundId ?? charge.id ?? undefined);
      break;
    }
  }
  if (eventId) {
    await db.prepare("INSERT OR IGNORE INTO shipsite_relay_events (event_id, event_type, processed_at_ms) VALUES (?, ?, ?)")
      .bind(eventId, String(event.type ?? "").slice(0, 120), Date.now()).run();
  }
  return { received: true };
}

export async function handleWebhook(request, env, db) {
  // A webhook the provider cannot verify is a refusal, not a failure: a 5xx
  // makes the provider retry an event we can never accept. Check the
  // signature first — with the provider not connected there is no secret, so
  // nothing verifies and the route answers 400.
  const payload = await request.text();
  const signatureHeader = request.headers.get("stripe-signature");
  const secret = env.STRIPE_WEBHOOK_SECRET;
  if (!signatureHeader || !secret) {
    return errJson("webhook_unverifiable", "The webhook signature is missing.", 400);
  }
  const parts = {};
  for (const piece of signatureHeader.split(",")) {
    const eq = piece.indexOf("=");
    if (eq > 0) parts[piece.slice(0, eq).trim()] = piece.slice(eq + 1).trim();
  }
  const expected = await hmacHex(secret, `${parts.t ?? ""}.${payload}`);
  if (!parts.v1 || parts.v1 !== expected) {
    return errJson("webhook_bad_signature", "The webhook signature did not verify.", 400);
  }
  let event;
  try {
    event = JSON.parse(payload);
  } catch {
    return errJson("bad_payload", "The webhook body is not JSON.", 400);
  }
  // Business fulfillment is shared with the platform relay receiver: one set
  // of rules, deduped across both entrances.
  try {
    await fulfillStripeEvent(event, { ...env, DB: db ?? env.DB });
  } catch (error) {
    console.error("webhook_handler_error", String(error?.message ?? error));
    // A webhook we could not apply is refused, not failed: a 5xx makes the
    // provider redeliver an event that will never verify or apply.
    return errJson("webhook_handler_failed", "The webhook could not be applied.", 400);
  }
  return json({ received: true });
}

export async function handlePortal(request, env, db) {
  const url = new URL(request.url);
  const wantsHtml = (request.headers.get("accept") || "").includes("text/html");
  const { session, user } = await userFromRequest(request, db);
  if (!session) {
    if (wantsHtml) {
      if (!googleConfigured(env)) {
        const target = new URL("/", url.origin);
        target.searchParams.set("sign_in", "google_auth_not_configured");
        return redirect(target.toString());
      }
      return redirect(
        `/api/auth/google/start?return=${encodeURIComponent("/api/pay/portal")}`,
      );
    }
    return errJson("sign_in_required", "Sign in to manage your plan.", 401);
  }
  if (!paymentsConfigured(env) || !user?.customer_id || !stripeSecret(env)) {
    if (wantsHtml) return redirect("/account/?portal=coming_soon");
    return errJson("payments_not_set_up", "Billing management is not connected yet — the site owner finishes this step.", 503);
  }
  const params = new URLSearchParams({ customer: user.customer_id, return_url: `${url.origin}/account/` });
  const response = await fetch(`${STRIPE_API}/billing_portal/sessions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${stripeSecret(env)}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: params.toString(),
  });
  const data = await response.json();
  if (!response.ok || !data.url) {
    if (wantsHtml) return redirect("/account/?portal=coming_soon");
    return errJson("portal_failed", "Billing management could not open — try again.", 502);
  }
  return redirect(data.url, 303);
}
