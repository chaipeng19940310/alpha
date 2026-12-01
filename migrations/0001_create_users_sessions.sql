-- AlphaCut accounts and platform tables.
-- users: one row per signed-in visitor (Google sign-in), with the plan state
-- the credit grants hang off (signup bonus once, monthly grant per period).
-- sessions: this site's own session store (backend contract).
-- shipsite_sessions: the platform's session table — QA inserts a test session
-- there and sends its token in the shipsite_session cookie, so this site's
-- auth must read exactly this shape (token_hash = SHA-256 hex of the token).
-- shipsite_contact_messages + shipsite_events: platform-fixed shapes.
-- site_secrets: small values this Worker generates itself (URL signing keys).
CREATE TABLE IF NOT EXISTS users (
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
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  token_hash TEXT UNIQUE NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS shipsite_sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT UNIQUE NOT NULL,
  user_sub TEXT,
  user_email TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS shipsite_contact_messages (
  id TEXT PRIMARY KEY,
  path TEXT,
  payload TEXT,
  created_at TEXT
);

CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT,
  path TEXT,
  props TEXT,
  occurred_at TEXT,
  sid TEXT
);

CREATE TABLE IF NOT EXISTS site_secrets (
  k TEXT PRIMARY KEY,
  v TEXT NOT NULL,
  created_at TEXT NOT NULL
);
