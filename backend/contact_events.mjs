// The platform-fixed routes: the contact form's store and the aggregate
// analytics event sink. Reserved names (purchase/refund/checkout_started/
// checkout_completed) are refused from the client — only the Worker writes
// those, at the webhook.

import { json, errJson, hex, nowIso, dayKey, readJson, visitorHash, usageFor, bumpUsage } from "./util.mjs";

const EVENT_NAME = /^[a-z][a-z0-9_]{1,39}$/;
const RESERVED_EVENT_NAMES = new Set(["purchase", "refund", "checkout_started", "checkout_completed", "checkout_error", "checkout_expired", "payment_failed", "paid_task", "trial_task"]);

export async function writeEvent(db, name, path, props = {}, sid = null, key = null) {
  const server = RESERVED_EVENT_NAMES.has(name);
  const id = (server ? "evs_" : "evt_") + (server && key ? key : hex(8));
  let propsJson = "{}";
  try {
    propsJson = JSON.stringify(props ?? {}).slice(0, 2048);
  } catch {
    propsJson = "{}";
  }
  await db
    .prepare("INSERT OR IGNORE INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(id, name, String(path ?? "").slice(0, 300), propsJson, nowIso(), sid ? String(sid).slice(0, 64) : null)
    .run();
  return id;
}

// POST /api/_site/contact  {email, message, name?, path?}
export async function handleContact(request, env, db) {
  const body = await readJson(request);
  if (!body || typeof body !== "object") return errJson("bad_request", "Send JSON: email, message.", 400);
  const message = String(body.message ?? "").trim();
  const email = String(body.email ?? "").trim();
  if (!message) return errJson("missing_message", "Write a message so we can help.", 400);
  if (message.length > 10000) return errJson("message_too_long", "Keep the message under 10,000 characters.", 400);
  if (!email || !email.includes("@")) return errJson("missing_email", "Add an email we can reply to.", 400);

  const visitor = await visitorHash(env, request, db);
  const rateSubject = `${visitor}:contact`;
  const ratePeriod = `${dayKey()}T${String(new Date().getUTCHours()).padStart(2, "0")}`;
  const { jobs_started } = await usageFor(db, rateSubject, ratePeriod);
  if (jobs_started >= 5) {
    return errJson("rate_limited", "Too many messages this hour — try again shortly.", 429);
  }
  await bumpUsage(db, rateSubject, ratePeriod, 0, 1);

  const id = "msg_" + hex(8);
  const path = String(body.path ?? new URL(request.url).pathname).slice(0, 300);
  await db
    .prepare("INSERT INTO shipsite_contact_messages (id, path, payload, created_at) VALUES (?, ?, ?, ?)")
    .bind(id, path, JSON.stringify({ name: body.name ?? null, email, message }), nowIso())
    .run();
  return json({ ok: true, id }, 201);
}

// POST /api/_site/events  {name, path?, props?, sid?}
export async function handleEvents(request, env, db) {
  const body = await readJson(request);
  if (!body || typeof body !== "object") return errJson("bad_request", "Send JSON: name.", 400);
  const name = String(body.name ?? "");
  if (!EVENT_NAME.test(name)) return errJson("bad_event_name", "Event names are snake_case, 2-40 chars.", 400);
  if (RESERVED_EVENT_NAMES.has(name)) {
    return errJson("reserved_event_name", "That event is written by the Worker, not the client.", 400);
  }
  const path = String(body.path ?? "");
  const props = body.props && typeof body.props === "object" && !Array.isArray(body.props) ? body.props : {};
  // The shared wall observer reports the offer and moment, but not the
  // site's reason. Enrich that same impression rather than count it twice.
  if (name === "paywall_shown" && !props.reason) {
    if (props.offer_id === "cloud-refine" || props.moment === "result") props.reason = "quality";
    else if (props.moment === "page") props.reason = "pricing";
    else if (typeof props.moment === "string") props.reason = props.moment;
  }
  const sid = typeof body.sid === "string" ? body.sid : null;
  await writeEvent(db, name, path, props, sid);
  return json({ ok: true });
}
