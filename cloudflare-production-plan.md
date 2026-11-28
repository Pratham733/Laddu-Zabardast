# Laddu Zabardast production migration

**Target:** Serve the shop at `ladduzabardast.com.de` with the Mac switched off. Use Cloudflare Pages for the Vite storefront, Workers Paid for the API, D1 for transactional data, R2 Standard for files, and Resend for transactional email. The web, Android, and iOS clients share `api.ladduzabardast.com.de`. Domain renewal is separate.

## Implementation status

The Worker code, local run instructions, data importer, and verification commands are in [the Worker directory](laddu-zabardast-api-worker/README.md). The same Go invoice renderer now runs in the local server and in Workers via WebAssembly. The checklist below includes production acceptance steps. Hosted CPU measurements, production data reconciliation, live Google and Resend checks, and traffic cutover require the target account. Local development uses isolated workerd, D1, and R2.

## 1. Resolve the free-plan constraints first

- [x] Add a sibling directory, `laddu-zabardast-api-worker/`, in the existing repo. Use TypeScript and Wrangler, with local D1 and R2 bindings for development. Keep the Go debugger and local MongoDB workflow usable throughout the migration.
- [ ] Implement four small production-shaped operations first: verify an existing Go bcrypt hash and create a new one at the current cost, render the branded invoice PDF, export a representative month of invoices, and process the largest supported product photo. Measure CPU on a deployed Free Worker with synthetic inputs. Record CPU errors and end-to-end latency, including the first request after inactivity. Local timings alone cannot settle this decision.
- [ ] If bcrypt exceeds budget, evaluate a managed authentication provider that can import the existing hashes and preserve email/password and Google linking. Confirm its quota, account recovery, and mobile integration before choosing it. Keep password strength intact. For expensive image or ZIP processing, evaluate resizing in the admin client with server-side validation and assembling ZIPs from authorized PDFs on the admin device. Prove downloads on phones as well as desktop. If new PDF generation still exceeds budget, price that operation and get approval before adding a paid dependency.

**Decision to proceed:** Record a viable, costed path for all four operations before porting the rest of the API. Workers Free currently allows 100,000 requests/day and 10 ms CPU per HTTP request. D1 Free currently allows 500 MB per database. R2 Standard includes 10 GB-month per month and charges for overages. Set usage alerts and check the Resend sending allowance against customer, admin, status, and reset messages. [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) · [D1 limits](https://developers.cloudflare.com/d1/platform/limits/) · [R2 pricing](https://developers.cloudflare.com/r2/pricing/) · [Resend pricing](https://resend.com/pricing)

## 2. Preserve the API contract and migrate data

- [ ] Inventory routes from the Go router and both web and mobile callers. Record methods, paths, aliases, IDs, cookie and mobile token behavior, errors, pagination, and download headers. Include `POST /create-order`, `GET /generate-invoice`, `GET /admin/invoices`, and `POST /admin/invoices/export`. Use this inventory to compare the two implementations.
- [ ] Create versioned D1 migrations for users and identities, addresses, catalog and sweetener prices, storefront settings, banners, reviews, carts, wishlists, orders, order items and custom-box contents, issued invoices, and pending email jobs. Add unique constraints for identity and invoice ownership, and indexes for customer history, invoice month, and pending jobs. Represent money in integer paise and reconcile totals against existing order snapshots.
- [ ] Write a repeatable MongoDB-to-D1 importer. Preserve existing IDs, Google identity links, password hashes, roles, timestamps, order snapshots, invoice numbers, and mail delivery state. Copy archived invoice PDFs byte-for-byte into a private R2 bucket. Copy legacy local uploads and resolve URLs in products and historical orders. Keep public catalog images in a separate bucket.
- [ ] Rehearse against a snapshot. Compare record counts, order totals by month and status, highest serial by invoice day, PDF checksums, image references, and missing relationships. Running the import twice must produce the same records and send zero emails.

## 3. Port shopping and account flows

- [ ] Implement password and Google signup/login, identity linking, logout, reset links, admin authorization, profiles, and multiple addresses. Preserve duplicate-email handling and mobile Google callbacks. Confirm that one user cannot view another user's orders, addresses, or invoices.
- [ ] Port catalog search and details, admin product and photo management, sweetener availability and prices, homepage toggles, banners, reviews, wishlist, cart, and custom boxes of 9 or 16. Preserve server-side validation for count and price.
- [ ] Implement COD checkout, instructions, reorder, customer/admin cancellation while pending, completion, and order details. Compute prices from authoritative data. Give each checkout attempt a stable request ID so a phone retry returns the original order. Save the order, item snapshots, cart changes, and notification jobs atomically in D1. [D1 transactional batches](https://developers.cloudflare.com/d1/worker-api/d1-database/#batch)

## 4. Preserve invoices and email delivery

- [ ] Allocate one immutable invoice per order using the existing India business date and six-digit daily serial. Enforce uniqueness on both order ID and day/serial. Initialize each imported day from its highest issued serial. Concurrent issue attempts and retries must return the committed number. Cover the India midnight boundary.
- [ ] Generate each new branded PDF from the frozen order details and store it under a stable, private R2 key. Track pending and ready states so a failed upload can resume with the same invoice number. Serve the same archived bytes to the customer, admin export, and customer email attachment. Preserve the current-month default, customer name, monthly filter, select-all, and selected ZIP download.
- [ ] Replace the Go background mail loop with a D1 outbox and a scheduled Worker. After checkout, attempt prompt dispatch and use the schedule to recover stranded jobs. Persist one job per event and recipient with a stable Resend idempotency key, bounded retries, and visible failure status. Keep reset links single-use with the existing expiry policy. Confirm receipt in separate controlled customer and admin inboxes and reconcile provider delivery status before replaying ambiguous sends.

## 5. Deploy and switch traffic

- [ ] Configure Pages with root `laddu-zabardast-fe`, build command `npm run build`, output `dist`, and `VITE_BACKEND_URL=https://api.ladduzabardast.com.de`. Verify direct navigation to product, reset-password, and admin pages. Rebuild the Capacitor apps with `MOBILE_BACKEND_URL` set to the same API. Store publication is a separate release.
- [ ] Bind D1 and both R2 buckets to the Worker. Configure production origins, Google redirect URIs, password-reset origin, and the verified Resend sending domain. Put signing keys, OAuth secrets, and the sending-only Resend key in Worker secrets. Confirm rotation of previously exposed credentials before handling live orders. Keep local configuration separate.
- [ ] Prepare domain records, copy existing mail/DNS records before switching nameservers, and verify TLS and Resend DNS. Exercise a full COD purchase, invoice attachment, cancellation/completion, and monthly admin export across the production hostnames and mobile clients using designated launch accounts.
- [ ] For existing live data, briefly pause writes and old mail dispatch, finish or reconcile in-flight sends, take the final backup, rerun the importer and reconciliation, switch the API, then enable exactly one mail dispatcher and reopen checkout. For a first launch, import only the catalog and accounts intended for production. Confirm the first real order, its invoice number, and both recipient jobs in the new system.

## 6. Rollback and routine releases

- [ ] Keep the last working Pages and Worker versions and a pre-cutover database and file backup. Before the first new write, reversal can use the prior deployment if it exists. After D1 accepts orders, roll back application code against compatible D1 schema first. Returning to MongoDB requires a write pause and reconciliation of new orders, invoice serials, files, and sent emails before switching. For a first launch with no prior live host, use a maintenance page while recovering.
- [ ] Connect deployments to the chosen Git branch. Run contract checks and builds on changes, apply backward-compatible schema additions before deploying dependent Worker code, and remove obsolete columns only in a later release. Monitor failed checkouts, Worker CPU errors, D1/R2 usage, pending mail age, and delivery failures. Schedule database exports and verify a restore with the corresponding R2 files.

**Production acceptance:** A customer can sign in by either method and place a COD order from the website or phone with the Mac offline. Retrying checkout creates one order and one invoice number. The customer and admin receive their intended emails. The admin can upload a photo and download a full month's invoices. A redeploy preserves all of these records.
