# Laddu Zabardast Cloudflare API

This Worker serves the existing web and Capacitor API routes. D1 stores application data. Separate R2 bindings hold catalog images and private invoices. The Go backend and Worker share the PDF renderer in `laddu-zabardast-be/src/invoicepdf`. The Worker build compiles it to WebAssembly using Go 1.25 or later. Commit the Go source and lockfile. The build regenerates the binary.

## Run locally

From this directory, use Node 22.12+ and Go 1.25+. Python 3.9+ is required for the snapshot tools.

```sh
npm ci
npm run db:local
npm test
npm run typecheck
npm run build
npm run dev
```

Wrangler starts a local server, normally on port 8787. The build command performs a dry run. Local D1 and R2 state is under the ignored `.wrangler/` directory. For local storefront integration set `VITE_BACKEND_URL=http://localhost:8787` and set `CORS_ORIGINS=http://localhost:7000,https://localhost,capacitor://localhost` in this directory's ignored `.env`. Match the actual storefront origin. The existing local Go debugger still works.

## Production configuration

- Use the Worker name in `wrangler.jsonc`. On a clean build runner install npm dependencies and Go before invoking `npm run deploy` from the Worker directory. Configure the existing D1 database ID for the `DB` binding and the bucket names for `IMAGES` and `INVOICES`. Apply D1 migrations before switching traffic.
- Use `CORS_ORIGINS` for the HTTPS storefront and native origins. Configure Pages for `laddu-zabardast-fe`, build with `npm run build`, publish `dist`, and set `VITE_BACKEND_URL` to the public Worker API. Use that same API for the mobile build's `MOBILE_BACKEND_URL`.
- Configure `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_WEB_ORIGIN`, and `GOOGLE_CALLBACK_URL`. Register the exact callback ending in `/auth/google/callback` with Google. OAuth handoff uses PKCE, one-time D1 records, and Google signing-key verification.
- Set `RESEND_API_KEY` as a Worker secret, `ORDER_EMAIL_FROM` to a sender on a verified domain, and `ORDER_EMAIL_ADMIN` to the fulfillment address. Optional `ORDER_EMAIL_REPLY_TO` handles replies. Set `PASSWORD_RESET_WEB_ORIGIN` to the storefront origin. The Worker uses Resend over HTTPS. Keep the existing local SMTP configuration for the Go debugger if desired.
- New invoice PDFs use the supplied fixed seller, banking and signature artwork. Set the applicable **HSN/SAC code** and **GST rate** for each product under **Admin → Products**. For Build-a-Box orders, configure `CUSTOM_BOX_HSN` and `CUSTOM_BOX_GST_RATE` for the assembled box. Configure the applicable values for your catalog.
- The exact product name **Assorted Laddu Box of 16** uses the supplied invoice example’s HSN `17049020` and 5% GST when its order has no product tax details. A saved classification takes precedence.
- New orders capture these settings at checkout. Invoices break out GST from the price customers already paid, apportion shop delivery charges and discounts to the items, and show IGST for interstate delivery or CGST and SGST for delivery within Uttar Pradesh. Amounts with missing tax settings or an unidentified destination state are marked pending. Previously archived PDFs keep their original bytes.
- Set `STORE_CONTACT_EMAIL` and comma-separated `STORE_CONTACT_PHONES` for public support contacts. `R2_PUBLIC_BASE_URL` can point to the public **images** bucket. Keep the invoices bucket private.
- Migration `0007_storefront_enquiries.sql` adds rate limiting for the public **Get in Touch** form. The form uses the configured Resend sender to email `snaptechnotrade@gmail.com` and sets replies to the customer's email. Set the footer's FSSAI number in `laddu-zabardast-fe/src/components/layout/contact-footer.tsx`.
- Apply D1 migrations before deploying the Worker. Configure delivery prefixes, fees and time ranges in **Admin → Delivery**, and subtotal-based offers in **Admin → Offers**. With no zones, checkout retains free delivery. Once a zone exists, a PIN must match a zone or the blank-prefix fallback. These settings belong to the production Worker and its D1 database.
- Imported users retain stored roles. New accounts start as customers. Assign the intended admin's stored role only after verifying ownership. Existing customers sign in again after cutover. The Worker checks hashed, expiring session tokens in D1 and accepts either the HTTP-only cookie or the app's bearer token.
- The Worker attempts to send emails immediately after checkout, cancellation, or delivery. A scheduled handler checks for pending retries every six hours. To inspect outstanding jobs, query `order_mail` for rows where `sent_at IS NULL`. Check provider delivery before replaying an ambiguous job, particularly after Resend's idempotency window.

## Import existing data

For a fresh store, apply the D1 migrations and skip this section. Create the first admin account after deploying the API and add products through the admin dashboard.

Prepare a consistent MongoDB snapshot in an ignored/private directory. Export each collection as relaxed Extended JSON using `mongoexport` (one document per line or a JSON array). Use the database name from the existing environment. Export `users`, `products`, `banners`, `storefrontSettings`, `reviews`, `carts`, `wishlists`, `orders`, and `issuedInvoices` into files named after each collection with a `.json` suffix. An empty file represents an empty collection.

```sh
python3 scripts/import-snapshot.py private/source private/import \
  --uploads ../laddu-zabardast-be/public/uploads --image-base https://images.ladduzabardast.com.de
npm run db:local
python3 scripts/load-objects.py private/import
npx wrangler d1 execute DB --local --file private/import/data.sql
```

The preparer validates the SQL using the schema, extracts historical PDFs unchanged, and writes a private manifest with object checksums, counts, order totals in paise, and highest invoice serials. The SQL contains personal data and password hashes. Store it outside Git. For a catalog-only preview, `node scripts/catalog-snapshot.mjs http://127.0.0.1:8080` emits SQL for products, public banners, and home settings.

For final cutover, pause old writes and email dispatch, reconcile in-flight mail, and prepare a fresh snapshot. Import it into an empty, migrated destination. Upload the verified R2 objects before enabling reads, then load the D1 SQL. Both loaders support remote operation via explicit `--remote`. Replaying the same SQL skips existing keys. A newer snapshot needs a fresh destination because changed or deleted rows are not synchronized. Compare the manifest to the destination before reopening the shop. Keep the backup and old deployment available for recovery.

## Free-plan acceptance

The separate Worker in `wrangler.diagnostics.jsonc` exercises password hashing, the actual shop invoice renderer, ZIP construction, and JPEG resizing with synthetic data. It has no D1 or R2 bindings. Configure a private `DIAGNOSTIC_TOKEN` and supply it in a bearer header. The POST routes are `/password/create`, `/password/verify`, `/invoice`, `/export` (PDF body), and `/photo` (JPEG body). Record Cloudflare CPU metrics on the intended plan. Local execution confirms behavior, not the hosted CPU budget. New web and phone builds resize large photos on the device and split large invoice exports across requests.
