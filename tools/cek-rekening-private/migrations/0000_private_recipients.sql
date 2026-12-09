CREATE TABLE IF NOT EXISTS private_recipients (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  provider TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  last_four TEXT NOT NULL,
  display_name TEXT NOT NULL,
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
  UNIQUE (owner_id, provider, fingerprint)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS private_recipient_api_keys (
  owner_id TEXT PRIMARY KEY,
  key_hash TEXT NOT NULL UNIQUE
);
