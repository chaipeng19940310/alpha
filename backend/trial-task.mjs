// Server-only trial measurement settlement for this site's trial_task policy
// (fixed project: the SHIPSITE_PROJECT_ID var, set in wrangler.toml for both
// environments). One trial_task row per logical cloud job is written by the
// Worker at that job's final settlement point — never from a browser:
// this module is only imported by the Worker's own job code, and the name is
// reserved in the client-facing event sink (backend/contact_events.mjs), so
// POST /api/_site/events refuses it.
//
// Facts only, from the server's own evidence:
// - access: free/paid read from the entitlement the job actually reserved.
//   The ledger is append-only and free credits (free-plan monthly grants,
//   signup credits) always spend first, so a job's index in that order says
//   which pool its reserved credit came from; purchased credits, packs
//   included, are the paid pool. Never read from lane, page copy, price,
//   catalog or the account's current plan.
// - outcome: ok only when a usable PNG was delivered to the buyer.
// - cost_micros: the backend receives no per-job provider cost from the
//   model account, so it stays null — never inferred from a price.
// - allowance: the free tier's per-30-days limit (backend/tiers.mjs).
// - hit: 1 on the one settlement where the account first has no free
//   entitlement left at reservation, 0 afterwards.
// - covered_from: null. Measurement under this policy starts with this code;
//   there is no earlier continuously measured window to attest to, and an
//   unknown stays null rather than a guessed date.
//
// Replays are safe: the row id is derived deterministically from
// ["trial_task", projectId, stableJobId] and the insert is INSERT OR IGNORE,
// so a settled job never gains a second row or new props.

import { nowIso } from "./util.mjs";
import { PLANS } from "./tiers.mjs";

// The ledger reasons that hand out credits the buyer paid nothing for.
const FREE_REASONS = ["monthly_grant", "signup"];
// The reasons that move credits out of (and, on a refund, back into) the
// account: a refunded failed job nets to zero spent.
const SPEND_REASONS = ["job", "refund"];

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function trialTaskRowId(projectId, stableJobId) {
  const input = JSON.stringify(["trial_task", projectId, stableJobId]);
  return "evs_" + (await sha256Hex(input)).slice(0, 16);
}

async function ledgerSum(db, userId, reasons) {
  const placeholders = reasons.map(() => "?").join(", ");
  const row = await db
    .prepare(`SELECT COALESCE(SUM(delta), 0) AS s FROM credit_ledger WHERE user_id = ? AND reason IN (${placeholders})`)
    .bind(userId, ...reasons)
    .first();
  return row?.s ?? 0;
}

export async function settleTrialTask(db, env, { jobId, userId, outcome, path = null }) {
  const projectId = env?.SHIPSITE_PROJECT_ID;
  if (!projectId || !jobId || !userId) return null;
  if (outcome !== "ok" && outcome !== "error") return null;
  try {
    // Net credits spent by this account so far (charge rows minus refunds),
    // written by the caller before this runs at both settlement points.
    const netSpent = -(await ledgerSum(db, userId, SPEND_REASONS));
    // The reserved credit's index in spend order: for a delivered job the
    // charge already sits in the ledger, so step back over this job itself;
    // a failed job's charge was refunded, so the net already excludes it.
    const reservedIndex = netSpent - (outcome === "ok" ? 1 : 0);
    const freeGranted = await ledgerSum(db, userId, FREE_REASONS);
    const access = reservedIndex < freeGranted ? "free" : "paid";

    const allowance = PLANS.free?.credits_per_month ?? 0;
    let hit = 0;
    // "Reaching it" is a fact about a free entitlement the account actually
    // had: an account never granted free credits (a paid account, or a
    // zero-allowance free tier) never reached the limit, so it stays 0.
    if (freeGranted > 0 && reservedIndex >= freeGranted) {
      // The free entitlement is gone at reservation; mark the first
      // settlement of this account that reached that point, once ever.
      const prior = await db
        .prepare(
          "SELECT id FROM shipsite_events WHERE name = 'trial_task' AND props LIKE ? AND props LIKE ? LIMIT 1"
        )
        .bind(`%"account":"${userId}"%`, '%"hit":1%')
        .first();
      hit = prior ? 0 : 1;
    }

    const props = {
      access,
      outcome,
      cost_micros: null, // no per-job provider cost reaches this backend; never inferred
      allowance,
      hit,
      covered_from: null, // no continuously measured window predates this policy
      account: userId,
    };
    const id = await trialTaskRowId(projectId, jobId);
    await db
      .prepare(
        "INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING"
      )
      .bind(id, "trial_task", path, JSON.stringify(props), nowIso(), null)
      .run();
    return id;
  } catch (error) {
    // Measurement must never break the buyer's job response.
    console.error("trial_task_settlement", String(error?.message ?? error));
    return null;
  }
}
