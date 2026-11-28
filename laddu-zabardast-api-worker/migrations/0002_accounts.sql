CREATE TABLE users (
  id TEXT PRIMARY KEY NOT NULL,
  email TEXT COLLATE NOCASE NOT NULL UNIQUE,
  password TEXT,
  googleSubject TEXT UNIQUE,
  role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer','admin')),
  firstName TEXT NOT NULL,
  lastName TEXT NOT NULL,
  phone TEXT,
  photoURL TEXT,
  picture TEXT,
  createdAt TEXT NOT NULL,
  addresses TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(addresses) AND json_type(addresses)='array')
);
CREATE TABLE sessions (
  digest TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires INTEGER NOT NULL
);
CREATE INDEX sessions_by_user ON sessions(user_id);
CREATE INDEX sessions_by_expiry ON sessions(expires);
CREATE TABLE password_resets (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  digest TEXT NOT NULL,
  issued INTEGER NOT NULL
);
