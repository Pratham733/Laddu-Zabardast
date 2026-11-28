-- Store the public API packet so both mobile clients retain legacy fields and IDs.
CREATE TABLE products (
  packet TEXT NOT NULL CHECK (json_valid(packet)),
  id TEXT GENERATED ALWAYS AS (json_extract(packet, '$.id')) STORED NOT NULL UNIQUE,
  name TEXT GENERATED ALWAYS AS (json_extract(packet, '$.name')) STORED NOT NULL,
  category TEXT GENERATED ALWAYS AS (json_extract(packet, '$.category')) STORED NOT NULL
);
CREATE INDEX products_by_category ON products(category);
CREATE TABLE storefront_settings (
  id TEXT PRIMARY KEY CHECK (id = 'home'),
  shortcuts TEXT NOT NULL CHECK (json_valid(shortcuts) AND json_type(shortcuts) = 'array')
);
CREATE TABLE banners (
  id TEXT PRIMARY KEY NOT NULL,
  packet TEXT NOT NULL CHECK (json_valid(packet))
);
