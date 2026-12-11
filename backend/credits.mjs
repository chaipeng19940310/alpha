// Credit balances, grants and ledger writes. The ledger is append-only;
// balance = SUM(delta) with expired one-time pass credits excluded.

import { hex, nowIso, monthKey } from "./util.mjs";
import { PLANS } from "./tiers.mjs";

export async function balanceFor(db, userId) {
  const row = await db
    .prepare(
      `SELECT COALESCE(SUM(delta), 0) AS balance FROM credit_ledger
       WHERE user_id = ?
         AND NOT (reason = 'purchase'
                  AND json_extract(COALESCE(meta, '{}'), '$.expires_at') IS NOT NULL
                  AND json_extract(meta, '$.expires_at') < ?)`
    )
    .bind(userId, nowIso())
    .first();
  return row?.balance ?? 0;
}

export async function ledgerEntry(db, { userId = null, visitorHash = null, delta, reason, jobId = null, meta = null }) {
  await db
    .prepare(
      "INSERT INTO credit_ledger (id, user_id, visitor_hash, delta, reason, job_id, meta, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    )
    .bind("l_" + hex(8), userId, visitorHash, delta, reason, jobId, meta ? JSON.stringify(meta) : null, nowIso())
    .run();
}

// The contract sells no trial and no bonus credit: Free runs on the visitor's
// own device and spends nothing, and a new account starts with a zero balance.
// The monthly grant (the tier's amount on paid plans) is lazy: whenever the
// user's period_start is not the current month, the current tier's monthly
// credits are granted and period_start moves to this month. The one-time pack
// credits land from the purchase itself and never expire.
export async function ensureGrants(db, user) {
  const month = monthKey();
  let delta = 0;
  if (!user.signup_granted) {
    await db
      .prepare("UPDATE users SET signup_granted = 1, updated_at = ? WHERE id = ?")
      .bind(nowIso(), user.id)
      .run();
  }
  const tier = PLANS[user.plan] ?? PLANS.free;
  const monthly = tier.credits_per_month ?? 0;
  if (monthly > 0 && user.period_start !== month) {
    await ledgerEntry(db, {
      userId: user.id,
      delta: monthly,
      reason: user.plan === "free" ? "monthly_grant" : "monthly_renewal",
    });
    delta += monthly;
  }
  if (delta > 0) {
    await db
      .prepare("UPDATE users SET period_start = ?, signup_granted = 1, updated_at = ? WHERE id = ?")
      .bind(month, nowIso(), user.id)
      .run();
  }
  return balanceFor(db, user.id);
}
