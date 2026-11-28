CREATE TABLE reviews (
 id TEXT PRIMARY KEY NOT NULL,
 packet TEXT NOT NULL CHECK(json_valid(packet)),
 product_id TEXT GENERATED ALWAYS AS (json_extract(packet,'$.productId')) STORED,
 user_id TEXT GENERATED ALWAYS AS (json_extract(packet,'$.userId')) STORED
);
CREATE INDEX reviews_by_product ON reviews(product_id);
CREATE TABLE reorders (
 user_id TEXT NOT NULL, request_id TEXT NOT NULL, order_id TEXT NOT NULL, receipt TEXT NOT NULL,
 PRIMARY KEY(user_id,request_id)
);
