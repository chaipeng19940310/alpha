// /api/pay/*: the plan facts endpoint (every tier's limits, exactly as the
// pricing contract sells them), checkout, the return hop, the billing portal
// and the payment webhook. Checkout, portal and webhook carry their real
// Stripe implementation but answer payments_not_set_up until the owner adds
// the payment platform's keys — the pages then honestly show plans as
// coming soon instead of offering a buy that stops on a missing account.

import { json, errJson, nowIso, monthKey, hmacHex, visitorHash, usageFor, dayKey } from "./util.mjs";
import { JOB_COSTS, PLANS, PAID_JOB_ENTITLEMENTS, PASS_ENTITLEMENTS, checkoutIdOf, ENTITLEMENT_CREDITS } from "./tiers.mjs";
import { userFromRequest, googleConfigured, paymentsConfigured, redirect } from "./auth.mjs";
import { balanceFor, ledgerEntry, ensureGrants } from "./credits.mjs";
import { writeEvent } from "./contact_events.mjs";

const STRIPE_API = "https://api.stripe.com/v1";

// A funnel mark must never break the purchase path: if the events store is
// unreachable the checkout goes on and only the mark is lost, so a visitor
// never sees a raw error where a payment page should open.
async function markEvent(db, name, props) {
  try {
    await writeEvent(db, name, "/api/pay/checkout", props);
  } catch {
    // Measurement is best effort; the payment is not.
  }
}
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
      id === "pass_500" ? PASS_ENTITLEMENTS : id === "free" ? {} : PAID_JOB_ENTITLEMENTS;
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
    if (id) products[tier] = id;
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
  const plan = (url.searchParams.get("plan") ?? "").replace(/-/g, "_");
  if (!PLANS[plan] || plan === "free") {
    if (wantsHtml) return redirect("/pricing/?checkout=unknown_plan");
    return errJson("unknown_plan", `Unknown plan. Valid plans: ${Object.keys(PLANS).filter((p) => p !== "free").join(", ")}.`, 400);
  }
  const { session, user } = await userFromRequest(request, db);
  // Funnel step "opened checkout": written on every entry into the checkout
  // address, before the sign-in hop, so the drop between the buy click and the
  // payment page is counted. signed_in:no is the visitor the sign-in wall
  // holds; checkout_started below marks the payment page actually opening.
  const offerSeen = (url.searchParams.get("offer") ?? "").slice(0, 64) || undefined;
  await markEvent(db, "checkout_open", {
    plan_id: plan,
    signed_in: session ? "yes" : "no",
    ...(offerSeen ? { offer_id: offerSeen } : {}),
  });
  // With the visitor's consent the plan they were buying is kept, so an
  // abandoned checkout is offered back once when they return (funnel step 8).
  if (url.searchParams.get("consent") === "1") {
    await rememberAbandoned(db, await recoveryKeys(request, env, db, user), plan, offerSeen);
  }
  if (!session) {
    // The browser is sent to sign in first; the checkout continues after.
    if (wantsHtml) {
      // First hop is always the sign-in start route: it decides between the
      // Google hand-off and the not-configured bounce, and returns here with
      // the plan, offer and consent the visitor arrived with — signing in must
      // not drop them on the home page or lose the plan they picked.
      const resume = `/api/pay/checkout?plan=${plan}${offerSeen ? `&offer=${encodeURIComponent(offerSeen)}` : ""}${url.searchParams.get("consent") === "1" ? "&consent=1" : ""}`;
      return redirect(`/api/auth/google/start?return=${encodeURIComponent(resume)}`);
    }
    return errJson("sign_in_required", "Sign in to buy a plan.", 401);
  }
  if (!paymentsConfigured(env)) {
    if (wantsHtml) return redirect("/pricing/?checkout=coming_soon");
    return errJson("payments_not_set_up", "Checkout is not connected yet — the site owner finishes this step. Nothing was charged.", 503);
  }
  const tier = PLANS[plan];
  // The offer the visitor clicked through with (data-shipsite-offer on the CTA,
  // carried here as ?offer=…): it rides on the checkout events and on the
  // cancel return so the pricing page can offer the same plan again.
  const offerId0 = (url.searchParams.get("offer") ?? "").slice(0, 64) || undefined;
  const mode = tier.credits_per_month ? "subscription" : "payment";
  const params = new URLSearchParams();
  params.set("mode", mode);
  params.set("success_url", `${url.origin}/api/pay/return?session_id={CHECKOUT_SESSION_ID}`);
  // The cancel return names the plan and the offer the visitor left, so the
  // pricing page can say what happened and offer the same plan again.
  params.set(
    "cancel_url",
    `${url.origin}/pricing/?checkout=cancelled&plan=${encodeURIComponent(plan)}${offerId0 ? `&offer=${encodeURIComponent(offerId0)}` : ""}`,
  );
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
  params.set("metadata[shipsite_project_id]", env.SHIPSITE_PROJECT_ID ?? "prj_60b9e137-4e2");
  if (mode === "subscription") {
    params.set("subscription_data[metadata][user_id]", user.id);
    params.set("subscription_data[metadata][plan]", plan);
    params.set("subscription_data[metadata][shipsite_project_id]", env.SHIPSITE_PROJECT_ID ?? "prj_60b9e137-4e2");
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
  const response = await fetch(`${STRIPE_API}/checkout/sessions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${stripeSecret(env)}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: params.toString(),
  });
  const data = await response.json();
  if (!response.ok || !data.url) {
    await markEvent(db, "checkout_error", { plan_id: plan, error: String(data?.error?.code ?? response.status) });
    if (wantsHtml) return redirect(`/pricing/?checkout=unavailable&plan=${encodeURIComponent(plan)}`);
    return errJson("checkout_failed", "Checkout could not start — try again.", 502);
  }
  // The payment page is about to open: this is the funnel's "Opened checkout"
  // step (a session exists and Stripe answered with its hosted page).
  await markEvent(db, "checkout_started", {
    plan_id: plan,
    ...(offerId0 ? { offer_id: offerId0 } : {}),
  });
  // The payment page is open: the recovery has been used, so it is offered
  // once and never again.
  await consumeAbandoned(db, await recoveryKeys(request, env, db, user));
  return redirect(data.url, 303);
}

// ---- abandoned-checkout recovery -----------------------------------------
// The visitor's consent (?consent=1 on the checkout link) lets the Worker keep
// the plan and offer an unfinished checkout was for, keyed on the signed-in
// user and on the visitor itself (so the sign-in wall does not lose it). When
// they come back, GET /api/pay/recovery answers that plan once and the pricing
// page offers exactly the plan they left. Opening the payment page or saying
// "not now" consumes it.
const RECOVERY_DAYS = 30;

async function recoveryKeys(request, env, db, user) {
  const keys = [`v:${await visitorHash(env, request, db)}`];
  if (user?.id) keys.unshift(`u:${user.id}`);
  return keys;
}

async function rememberAbandoned(db, keys, plan, offerId) {
  for (const subject of keys) {
    await db
      .prepare(
        `INSERT INTO abandoned_checkouts (subject, plan, offer_id, created_at, consumed_at)
         VALUES (?, ?, ?, ?, NULL)
         ON CONFLICT(subject) DO UPDATE SET
           plan = excluded.plan, offer_id = excluded.offer_id,
           created_at = excluded.created_at, consumed_at = NULL`
      )
      .bind(subject, plan, offerId ?? null, nowIso())
      .run();
  }
}

async function consumeAbandoned(db, keys) {
  for (const subject of keys) {
    await db
      .prepare("UPDATE abandoned_checkouts SET consumed_at = ? WHERE subject = ? AND consumed_at IS NULL")
      .bind(nowIso(), subject)
      .run();
  }
}

// The plan names the pages link with are the contract's hyphenated ids
// (starter-annual, pass-500); the tier table uses underscores.
export async function handleRecovery(request, env, db) {
  const { user } = await userFromRequest(request, db);
  const keys = await recoveryKeys(request, env, db, user);
  const cutoff = new Date(Date.now() - RECOVERY_DAYS * 86400_000).toISOString();
  for (const subject of keys) {
    const row = await db
      .prepare(
        `SELECT plan, offer_id FROM abandoned_checkouts
         WHERE subject = ? AND consumed_at IS NULL AND created_at > ?
         ORDER BY created_at DESC LIMIT 1`
      )
      .bind(subject, cutoff)
      .first();
    if (row?.plan && PLANS[row.plan] && row.plan !== "free") {
      return json({
        plan: row.plan.replace(/_/g, "-"),
        offer_id: row.offer_id ?? null,
        plan_label: PLANS[row.plan].label,
      });
    }
  }
  return json({ plan: null, offer_id: null });
}

export async function handleRecoveryConsume(request, env, db) {
  const { user } = await userFromRequest(request, db);
  await consumeAbandoned(db, await recoveryKeys(request, env, db, user));
  return json({ ok: true });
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
  if (plan === "pass_500") {
    const expiresAt = new Date(Date.now() + (tier.valid_days ?? 31) * 24 * 3600 * 1000).toISOString();
    await ledgerEntry(db, { userId: user.id, delta: tier.credits, reason: "purchase", meta: csId ? { plan, expires_at: expiresAt, session_id: csId } : { plan, expires_at: expiresAt } });
    await db.prepare("UPDATE users SET pass_until = ?, customer_id = ?, updated_at = ? WHERE id = ?")
      .bind(expiresAt, customerId, now, user.id).run();
    return;
  }
  await ledgerEntry(db, { userId: user.id, delta: tier.credits_per_month, reason: "monthly_renewal", meta: csId ? { session_id: csId } : null });
  await db.prepare("UPDATE users SET plan = ?, period_start = ?, subscription_id = ?, customer_id = ?, updated_at = ? WHERE id = ?")
    .bind(plan, monthKey(), typeof checkoutSession.subscription === "string" ? checkoutSession.subscription : null, customerId, now, user.id).run();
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
  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const cs = event.data?.object ?? {};
        const userId = cs.client_reference_id ?? cs.metadata?.user_id ?? null;
        const plan = cs.metadata?.plan ?? null;
        const amountUsd = typeof cs.amount_total === "number" ? cs.amount_total / 100 : null;
        const user = userId ? await db.prepare("SELECT * FROM users WHERE id = ?").bind(userId).first() : null;
        if (user && plan && PLANS[plan]) await activatePurchase(db, user, plan, cs);
        // The funnel's own completion event, written once per checkout:
        // Stripe redelivers completed events, and the session id keys the
        // dedupe.
        const csId = typeof cs.id === "string" ? cs.id : null;
        const seen = csId
          ? await db.prepare("SELECT id FROM shipsite_events WHERE name = 'checkout_completed' AND json_extract(props, '$.session_id') = ?").bind(csId).first()
          : null;
        if (!seen) {
          await writeEvent(db, "checkout_completed", "/api/pay/webhook", { plan, amount_usd: amountUsd, session_id: csId });
        }
        await writeEvent(db, "purchase", "/api/pay/webhook", { tier: plan, plan, amount_usd: amountUsd });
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
        await writeEvent(db, "refund", "/api/pay/webhook", { amount_usd: amountUsd });
        break;
      }
    }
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
      return redirect("/api/auth/google/start?return=%2Faccount%2F");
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
