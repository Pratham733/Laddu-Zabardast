CREATE TABLE google_flows (
  id TEXT PRIMARY KEY, challenge TEXT NOT NULL, verifier TEXT NOT NULL, nonce TEXT NOT NULL,
  platform TEXT NOT NULL, automatic INTEGER NOT NULL, link_user TEXT,
  expires INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending', identity TEXT, handoff TEXT
);
CREATE INDEX google_flow_expiry ON google_flows(expires);
