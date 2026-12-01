-- The credit ledger is append-only: every credit that enters or leaves a
-- balance is one row. user_id is NULL for anonymous-allowance movements
-- (those carry the visitor hash instead, in visitor_hash).
CREATE TABLE IF NOT EXISTS credit_ledger (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  visitor_hash TEXT,
  delta INTEGER NOT NULL,
  reason TEXT NOT NULL,
  job_id TEXT,
  meta TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ledger_user ON credit_ledger(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_ledger_visitor ON credit_ledger(visitor_hash, created_at);
