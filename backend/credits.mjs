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

// The signup bonus lands once (5 credits). The monthly grant (30 on Free, the
// tier's amount on paid plans) is lazy: whenever the user's period_start is
// not the current month, the current tier's monthly credits are granted and
// period_start moves to this month. New users have period_start NULL, so
// their first month's 30 credits land on first use together with the bonus.
export async function ensureGrants(db, user) {
  const month = monthKey();
  // Evaluate eligibility inside the transaction, not on a user row read
  // before another request could have posted the same allowance.
  const tier = PLANS[user.plan] ?? PLANS.free;
  const monthly = tier.credits_per_month ?? 0;
  if (!user.signup_granted || (monthly > 0 && user.period_start !== month)) {
    const now = nowIso();
    await db.batch([
      db.prepare(`INSERT INTO credit_ledger (id,user_id,delta,reason,created_at)
        SELECT ?,id,?,'signup_bonus',? FROM users WHERE id=? AND signup_granted=0`)
        .bind("l_" + hex(8), PLANS.free.signup_credits, now, user.id),
      db.prepare(`INSERT INTO credit_ledger (id,user_id,delta,reason,created_at)
        SELECT ?,id,?,?,? FROM users WHERE id=? AND plan=? AND ?>0 AND period_start IS NOT ?`)
        .bind("l_" + hex(8), monthly, user.plan === "free" ? "monthly_grant" : "monthly_renewal", now, user.id, user.plan, monthly, month),
      db.prepare(`UPDATE users SET signup_granted=1,period_start=CASE WHEN plan=? AND ?>0 THEN ? ELSE period_start END,updated_at=? WHERE id=?`)
        .bind(user.plan, monthly, month, now, user.id),
    ]);
  }
  return balanceFor(db, user.id);
}
