// The Worker stands up its own schema in any fresh D1 (the platform's
// miniflare backend smoke, local `wrangler dev`, a newly created database
// before migrations are applied). Every statement is idempotent and mirrors
// migrations/0001–0004 exactly — keep the two in sync: the migration files
// are the record applied to the owner's real databases (wrangler d1
// migrations apply), this module is what makes a fresh environment work.
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  google_sub TEXT UNIQUE NOT NULL,
  email TEXT NOT NULL,
  name TEXT,
  plan TEXT NOT NULL DEFAULT 'free',
  period_start TEXT,
  signup_granted INTEGER NOT NULL DEFAULT 0,
  customer_id TEXT,
  subscription_id TEXT,
  pass_until TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
)`,
  `CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  token_hash TEXT UNIQUE NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
)`,
  `CREATE TABLE IF NOT EXISTS shipsite_sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT UNIQUE NOT NULL,
  user_sub TEXT,
  user_email TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
)`,
  `CREATE TABLE IF NOT EXISTS shipsite_contact_messages (
  id TEXT PRIMARY KEY,
  path TEXT,
  payload TEXT,
  created_at TEXT
)`,
  `CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT,
  path TEXT,
  props TEXT,
  occurred_at TEXT,
  sid TEXT
)`,
  `CREATE TABLE IF NOT EXISTS site_secrets (
  k TEXT PRIMARY KEY,
  v TEXT NOT NULL,
  created_at TEXT NOT NULL
)`,
  `CREATE TABLE IF NOT EXISTS credit_ledger (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  visitor_hash TEXT,
  delta INTEGER NOT NULL,
  reason TEXT NOT NULL,
  job_id TEXT,
  meta TEXT,
  created_at TEXT NOT NULL
)`,
  `CREATE INDEX IF NOT EXISTS idx_ledger_user ON credit_ledger(user_id, created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_ledger_visitor ON credit_ledger(visitor_hash, created_at)`,
  `CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  visitor_hash TEXT,
  job_type TEXT NOT NULL,
  units INTEGER NOT NULL,
  credits INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  file_key TEXT,
  mask_key TEXT,
  result_key TEXT,
  fal_request_id TEXT,
  fal_status_url TEXT,
  fal_response_url TEXT,
  failure_reason TEXT,
  mask_points TEXT,
  mask_brush_px INTEGER,
  watermark INTEGER NOT NULL DEFAULT 0,
  lane TEXT NOT NULL DEFAULT 'standard',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  completed_at TEXT
)`,
  `CREATE INDEX IF NOT EXISTS idx_jobs_user ON jobs(user_id, created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_jobs_visitor ON jobs(visitor_hash, created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status, updated_at)`,
  `CREATE TABLE IF NOT EXISTS abandoned_checkouts (
  subject TEXT PRIMARY KEY,
  plan TEXT NOT NULL,
  offer_id TEXT,
  created_at TEXT NOT NULL,
  consumed_at TEXT
)`,
  `CREATE TABLE IF NOT EXISTS usage_counters (
  subject TEXT NOT NULL,
  period TEXT NOT NULL,
  credits_used INTEGER NOT NULL DEFAULT 0,
  jobs_started INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (subject, period)
)`,
];

let ready = null;

// Runs once per isolate; every later request awaits an already-settled
// promise. On failure the memo resets so the next request retries.
export function ensureSchema(db) {
  if (!ready) {
    ready = db.batch(SCHEMA.map((sql) => db.prepare(sql))).catch((error) => {
      ready = null;
      throw error;
    });
  }
  return ready;
}
