CREATE TABLE storefront_enquiry_limits (
  client TEXT PRIMARY KEY,
  hour INTEGER NOT NULL,
  attempts INTEGER NOT NULL
);
CREATE INDEX storefront_enquiry_limits_hour ON storefront_enquiry_limits(hour);
