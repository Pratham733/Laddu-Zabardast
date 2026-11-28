CREATE TABLE carts (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, items TEXT NOT NULL);
CREATE TABLE wishlists (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, items TEXT NOT NULL);
CREATE TABLE orders (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL,
  request_id TEXT NOT NULL, request_hash TEXT NOT NULL,
  packet TEXT NOT NULL CHECK(json_valid(packet)), UNIQUE(user_id,request_id)
);
CREATE INDEX orders_by_user ON orders(user_id);
CREATE TABLE invoices (
  order_id TEXT PRIMARY KEY, user_id TEXT NOT NULL,
  day TEXT NOT NULL CHECK(length(day)=8),
  serial INTEGER NOT NULL CHECK(serial BETWEEN 1 AND 999999),
  issued_at TEXT NOT NULL, customer TEXT NOT NULL, total_paise INTEGER NOT NULL, snapshot TEXT NOT NULL CHECK(json_valid(snapshot)),
  UNIQUE(day,serial)
);
CREATE TABLE order_mail (
  order_id TEXT NOT NULL, event TEXT NOT NULL, kind TEXT NOT NULL,
  recipient TEXT NOT NULL, due INTEGER NOT NULL DEFAULT 0,
  sent_at TEXT, attempts INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(order_id,event,kind)
);
CREATE INDEX mail_ready ON order_mail(due) WHERE sent_at IS NULL;
