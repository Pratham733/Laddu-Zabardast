ALTER TABLE orders ADD COLUMN deleted_at TEXT;

CREATE TABLE delivery_settings (
  kind TEXT PRIMARY KEY CHECK (kind IN ('zones', 'offers')),
  rules TEXT NOT NULL CHECK (json_valid(rules) AND json_type(rules) = 'array'),
  revision INTEGER NOT NULL
);
