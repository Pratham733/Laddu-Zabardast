import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { createHash, randomUUID } from "node:crypto";
import { createTestHarness, unstable_splitSqlQuery } from "wrangler";
import jpeg from "jpeg-js";
import { PDFDocument } from "pdf-lib";
const token = randomUUID();
const harness = createTestHarness({
  workers: [
    {
      configPath: "./wrangler.jsonc",
      vars: {
        GOOGLE_CLIENT_ID: "fixture",
        GOOGLE_CALLBACK_URL: "https://api.example.com/auth/google/callback",
        GOOGLE_WEB_ORIGIN: "https://ladduzabardast.com.de",
      },
      secrets: { GOOGLE_CLIENT_SECRET: "test-only", RESEND_API_KEY: "" },
    },
    {
      configPath: "./wrangler.diagnostics.jsonc",
      secrets: { DIAGNOSTIC_TOKEN: token },
    },
  ],
});
try {
  await harness.listen();
  const api = harness.getWorker("laddu-zabardast-api");
  const { DB } = await api.getEnv();
  for (const file of (await readdir("migrations")).sort()) {
    for (const sql of unstable_splitSqlQuery(
      await readFile("migrations/" + file, "utf8")
    ))
      await DB.prepare(sql).run();
  }
  const product = {
    id: "p1",
    _id: "p1",
    name: "100% Laddu",
    available: true,
    category: "laddu",
    price: 40,
  };
  await DB.prepare("INSERT INTO products(packet) VALUES (?)")
    .bind(JSON.stringify(product))
    .run();
  for (const path of [
    "/products",
    "/products?category=laddu",
    "/products/search?q=%25",
  ]) {
    assert.deepEqual(await (await api.fetch(path)).json(), {
      products: [product],
    });
  }
  for (const path of [
    "/products/p1",
    "/get-product?productId=p1",
    "/products/get-product?productId=p1",
  ]) {
    assert.deepEqual(await (await api.fetch(path)).json(), { product });
  }
  assert.equal((await api.fetch("/products/search?q=")).status, 400);
  assert.deepEqual(
    await (await api.fetch("/products?category=pickle")).json(),
    { products: [] }
  );
  assert.deepEqual(await (await api.fetch("/storefront/settings")).json(), {
    hiddenShortcuts: [],
  });
  assert.equal((await api.fetch("/storefront/contact")).status, 200);
  assert.equal((await api.fetch("/banner")).status, 200);
  assert.equal(
    (
      await api.fetch("/health", {
        headers: { Origin: "https://other.example" },
      })
    ).status,
    403
  );
  console.log("Catalog routes, validation, and origin policy passed");

  const preflight = await api.fetch("/create-order", {
    method: "OPTIONS",
    headers: {
      Origin: "https://ladduzabardast.com.de",
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "idempotency-key",
    },
  });
  assert.equal(preflight.status, 204);
  assert.match(preflight.headers.get("Access-Control-Allow-Headers"), /idempotency-key/i);

  const postJson = (path, body, token) =>
    api.fetch(path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify(body),
    });
  const credentials = {
    email: "buyer@example.com",
    password: "fixture-password",
    firstName: "Sample",
    lastName: "Buyer",
  };
  const { token: session, user } = await (
    await postJson("/signup", credentials)
  ).json();
  assert.ok(session && user.id);
  assert.equal((await postJson("/signup", credentials)).status, 400);
  assert.equal((await postJson("/login", credentials)).status, 200);
  assert.equal(
    (await postJson("/login", { ...credentials, password: "wrong" })).status,
    400
  );
  const auth = { Authorization: "Bearer " + session };

  const enquiry = {
    requestId: randomUUID(), name: "Sample Buyer", email: "buyer@example.com",
    phone: "+91 9876543210", message: "Do you make gift boxes?",
  };
  assert.equal((await postJson("/storefront/enquiries", { ...enquiry, phone: "123" })).status, 400);
  assert.equal((await postJson("/storefront/enquiries", { ...enquiry, message: "a".repeat(32_000) })).status, 413);
  for (let attempt = 0; attempt < 5; attempt++) {
    assert.equal((await postJson("/storefront/enquiries", enquiry)).status, 503);
  }
  assert.equal((await postJson("/storefront/enquiries", enquiry)).status, 429);
  console.log("Storefront enquiry validation and rate limit passed");
  assert.equal((await api.fetch("/profile", { headers: auth })).status, 200);
  const addressPayload = { street: "1 Road", city: "Delhi", state: "Delhi", postalCode: "110001", phone: "+919876543210" };
  const addressResponse = await postJson("/address/create", addressPayload, session);
  assert.equal(addressResponse.status, 200);
  const { addressId } = await addressResponse.json();
  const addressEdit = await api.fetch("/address/update/" + addressId, {
    method: "PUT", headers: { ...auth, "Content-Type": "application/json" },
    body: JSON.stringify({ street: "2 Road", city: "Delhi", state: "Delhi", postalCode: "110001" }),
  });
  assert.equal(addressEdit.status, 200);
  const addressList = await (await api.fetch("/address", { headers: auth })).json();
  assert.equal(addressList.addresses[0].phone, addressPayload.phone);
  assert.equal((await postJson("/address/create", { ...addressPayload, phone: "123" }, session)).status, 400);
  assert.equal((await postJson("/address/create", { ...addressPayload, state: "Uttar Pradesh" }, session)).status, 400);
  const order = {
    requestId: randomUUID(),
    totalAmount: 84,
    shippingDetails: {
      name: "Buyer",
      city: "Delhi",
      state: "Delhi",
      postalCode: "110001",
      email: "buyer@example.com",
    },
    items: [{ productId: "p1", quantity: 2 }],
    paymentMethod: "cod",
  };
  const checkoutInput = { pin: "110001", state: "Delhi", items: order.items };
  assert.equal((await postJson("/checkout/quote", checkoutInput)).status, 401);
  assert.equal((await postJson("/checkout/quote", { ...checkoutInput, state: "Uttar Pradesh" }, session)).status, 400);
  assert.equal((await postJson("/checkout/quote", { ...checkoutInput, pin: "999999" }, session)).status, 400);
  const checkoutQuote = await postJson("/checkout/quote", checkoutInput, session);
  assert.equal(checkoutQuote.status, 200, await checkoutQuote.clone().text());
  const pricedCheckout = await checkoutQuote.json();
  assert.deepEqual([pricedCheckout.subtotal, pricedCheckout.igstPaise, pricedCheckout.totalPaise, pricedCheckout.minDays], [80, 400, 8400, 1]);
  const result = await postJson("/create-order", order, session);
  assert.equal(result.status, 201, await result.clone().text());
  const { orderId, order: placedOrder } = await result.json();
  assert.equal(placedOrder.gstAmount, 4);
  assert.equal(placedOrder.taxExclusive, true);
  assert.deepEqual(placedOrder.items[0].invoiceTax, { hsn: "21069099", gstRate: 5 });
  assert.equal((await postJson("/create-order", { ...order, requestId: randomUUID(), totalAmount: 80 }, session)).status, 409);
  assert.equal((await postJson("/create-order", {
    ...order, requestId: randomUUID(), shippingDetails: { ...order.shippingDetails, state: "" },
  }, session)).status, 400);
  assert.equal(
    (await (await postJson("/create-order", order, session)).json()).orderId,
    orderId
  );
  assert.equal(
    (await postJson("/create-order", { ...order, totalAmount: 1 }, session))
      .status,
    409
  );
  const getPdf = () =>
    api.fetch("/generate-invoice?orderId=" + orderId, { headers: auth });
  const initial = await getPdf();
  assert.equal(initial.status, 200, await initial.clone().text());
  const issued = Buffer.from(await initial.arrayBuffer());
  assert.equal((await PDFDocument.load(issued)).getPageCount(), 1);
  assert.deepEqual(Buffer.from(await (await getPdf()).arrayBuffer()), issued);
  assert.equal(
    (await api.fetch("/admin/invoices", { headers: auth })).status,
    403
  );
  await DB.prepare("UPDATE users SET role='admin' WHERE id=?")
    .bind(user.id)
    .run();
  const history = await (
    await api.fetch("/admin/invoices", { headers: auth })
  ).json();
  assert.equal(history.invoices[0].orderId, orderId);
  for (const selection of [{}, { all: true, orderIds: [orderId] }]) {
    assert.equal((await postJson(
      "/admin/invoices/export",
      { month: history.month, ...selection },
      session,
    )).status, 400);
  }
  const zip = await postJson(
    "/admin/invoices/export",
    { month: history.month, all: true },
    session
  );
  assert.equal(
    Buffer.from(await zip.arrayBuffer())
      .subarray(0, 2)
      .toString(),
    "PK"
  );
  assert.equal(
    (await postJson("/orders/" + orderId + "/cancel", {}, session)).status,
    200
  );
  console.log(
    "Account, COD checkout replay, archived PDF, admin ZIP, and cancellation passed"
  );

  const other = await (
    await postJson("/signup", { ...credentials, email: "second@example.com" })
  ).json();
  const otherHeaders = { Authorization: "Bearer " + other.token };
  assert.equal((await api.fetch("/admin/user-contacts", { headers: otherHeaders })).status, 403);
  assert.equal((await api.fetch("/admin/user-contacts")).status, 401);
  const contacts = await api.fetch("/admin/user-contacts", { headers: auth });
  assert.equal(contacts.status, 200, await contacts.clone().text());
  assert.equal(contacts.headers.get("Cache-Control"), "private, no-store");
  const { users } = await contacts.json();
  assert.deepEqual(Object.keys(users[0]).sort(), ["email", "id", "name", "phone"]);
  assert.equal(users.find(entry => entry.id === user.id).phone, addressPayload.phone);
  assert.equal(
    (
      await api.fetch("/generate-invoice?orderId=" + orderId, {
        headers: otherHeaders,
      })
    ).status,
    404
  );
  assert.equal(
    (await api.fetch("/cart/" + user.id, { headers: otherHeaders })).status,
    403
  );
  const reorderId = randomUUID();
  for (let n = 0; n < 2; n++) {
    const repeat = await postJson(
      "/orders/" + orderId + "/reorder",
      { requestId: reorderId },
      session
    );
    assert.equal(repeat.status, 200);
    assert.equal((await repeat.json()).items[0].quantity, 2);
  }
  const review = await (
    await postJson(
      "/products/p1/reviews",
      { rating: 5, comment: "Good" },
      other.token
    )
  ).json();
  assert.equal(
    (await (await api.fetch("/products/p1/reviews")).json()).reviews[0].id,
    review.review.id
  );
  assert.equal(
    (await postJson("/products/create", { name: "new" }, other.token)).status,
    403
  );
  const invalidLaddu = await postJson("/products/create", {
    name: "Laddu by weight", category: "laddu", price: 300, weight: "0.5kg", imageUrl: "/example.jpg",
  }, session);
  assert.equal(invalidLaddu.status, 400);
  const created = await postJson(
    "/products/create",
    {
      name: "Besan",
      category: "laddu",
      price: 900,
      weight: "Box of 9",
      imageUrl: "/example.jpg",
      packSizes: [{ id: "sixteen", label: "Box of 16", price: 1440 }],
      sweetenerPrices: { honey: 970 },
    },
    session
  );
  assert.equal(created.status, 201);
  const newId = (await created.json()).product.id;
  const coconutResponse = await postJson("/products/create", {
    name: "Coconut", category: "laddu", price: 750, weight: "Box of 9", imageUrl: "/example.jpg",
    sweetenerPrices: { honey: 810 },
  }, session);
  assert.equal(coconutResponse.status, 201);
  const coconutId = (await coconutResponse.json()).product.id;
  async function addBoxVariety(name, price) {
    const response = await postJson("/products/create", {
      name, category: "laddu", price, weight: "Box of 9", imageUrl: "/example.jpg",
      sweetenerPrices: { honey: price + 90 },
    }, session);
    assert.equal(response.status, 201);
    return (await response.json()).product.id;
  }
  const tilId = await addBoxVariety("Til", 600);
  const pistaId = await addBoxVariety("Pista", 900);
  const boxCatalog = await (await api.fetch("/products?category=laddu&pack=box")).json();
  assert.deepEqual(boxCatalog.products.map(product => product.id), [newId, coconutId, tilId, pistaId]);
  const custom = {
    ...order,
    requestId: randomUUID(),
    totalAmount: 787.5,
    items: [
      {
        box: { size: 9, items: [{ productId: newId, quantity: 3 }, { productId: coconutId, quantity: 3 }, { productId: tilId, quantity: 3 }] },
        quantity: 1,
      },
    ],
  };
  const mixedOrder = await postJson("/create-order", custom, other.token);
  assert.equal(mixedOrder.status, 201, await mixedOrder.clone().text());
  const defaultBox = (await mixedOrder.json()).order.items[0];
  assert.equal(defaultBox.price, 750);
  const honeyBox = { box: { ...custom.items[0].box, sweetener: "honey" }, quantity: 1 };
  const cartPath = "/cart/" + other.user.id;
  const savedBoxes = await api.fetch(cartPath, {
    method: "PUT", headers: { ...otherHeaders, "Content-Type": "application/json" },
    body: JSON.stringify({ items: [custom.items[0], honeyBox] }),
  });
  assert.equal(savedBoxes.status, 200, await savedBoxes.clone().text());
  const reloadedBoxes = await (await api.fetch(cartPath, { headers: otherHeaders })).json();
  const [defaultLine, honeyLine] = reloadedBoxes.items;
  assert.equal(defaultLine.id, defaultBox.id);
  assert.notEqual(honeyLine.id, defaultLine.id);
  assert.equal(honeyLine.price, 823.33);
  assert.equal(honeyLine.boxBasePrice, 750);
  assert.equal(honeyLine.sweetener, "honey");
  const honeyQuote = await postJson("/checkout/quote", {
    pin: custom.shippingDetails.postalCode, state: custom.shippingDetails.state, items: [honeyBox],
  }, other.token);
  assert.equal(honeyQuote.status, 200, await honeyQuote.clone().text());
  const { totalPaise } = await honeyQuote.json();
  const honeyOrder = await postJson("/create-order", {
    ...custom, requestId: randomUUID(), items: [honeyBox], totalAmount: totalPaise / 100,
  }, other.token);
  assert.equal(honeyOrder.status, 201, await honeyOrder.clone().text());
  const orderedHoney = await honeyOrder.json();
  assert.equal(orderedHoney.order.items[0].box.sweetener, "honey");
  const reorderedHoney = await postJson("/orders/" + orderedHoney.orderId + "/reorder", { requestId: randomUUID() }, other.token);
  assert.equal(reorderedHoney.status, 200, await reorderedHoney.clone().text());
  assert.equal((await reorderedHoney.json()).items.find(line => line.id === honeyLine.id).quantity, 2);
  assert.equal((await postJson("/create-order", {
    ...custom, requestId: randomUUID(), items: [{ ...honeyBox, box: { ...honeyBox.box, sweetener: "sugarfree" } }],
  }, other.token)).status, 400);
  const withCustomBox = (size, items, totalAmount) => ({
    ...custom, requestId: randomUUID(), totalAmount, items: [{ quantity: 1, box: { size, items } }],
  });
  const large = withCustomBox(16, [
    { productId: newId, quantity: 4 }, { productId: coconutId, quantity: 4 },
    { productId: tilId, quantity: 4 }, { productId: pistaId, quantity: 4 },
  ], 1428);
  large.shippingDetails = { ...large.shippingDetails, city: "Noida", state: "Uttar Pradesh", postalCode: "201301" };
  const largeOrder = await postJson("/create-order", large, other.token);
  assert.equal(largeOrder.status, 201, await largeOrder.clone().text());
  assert.equal((await largeOrder.json()).order.gstAmount, 68);
  for (const [size, types] of [[9, 4], [16, 5]]) {
    const items = Array.from({ length: types }, (_, index) => ({ productId: `type-${index}`, quantity: index ? 1 : size - types + 1 }));
    const tooMany = await postJson("/create-order", withCustomBox(size, items, 0), other.token);
    assert.equal(tooMany.status, 400);
    assert.match(await tooMany.text(), new RegExp(`exactly ${types - 1} different varieties`));
  }
  assert.equal((await postJson("/create-order", withCustomBox(9, [{ productId: "p1", quantity: 9 }], 360), other.token)).status, 400);
  assert.equal(
    (
      await postJson(
        "/create-order",
        { ...custom, requestId: randomUUID(), totalAmount: 80 },
        other.token
      )
    ).status,
    409
  );
  for (const items of [
    [{ productId: newId, quantity: 6 }, { productId: coconutId, quantity: 3 }],
    [{ productId: newId, quantity: 3 }, { productId: newId, quantity: 3 }, { productId: tilId, quantity: 3 }],
    [{ productId: newId, quantity: 4 }, { productId: coconutId, quantity: 3 }, { productId: tilId, quantity: 2 }],
  ]) {
    assert.equal((await postJson("/create-order", withCustomBox(9, items, 0), other.token)).status, 400);
  }
  const photos = new FormData();
  const jpegData = jpeg.encode(
    { width: 2, height: 2, data: Buffer.alloc(16, 255) },
    82
  ).data;
  photos.append(
    "image",
    new File([jpegData], "product.jpg", { type: "image/jpeg" })
  );
  const multipart = new Response(photos);
  const uploaded = await api.fetch("/upload-product-image", {
    method: "POST",
    headers: { ...auth, "Content-Type": multipart.headers.get("Content-Type") },
    body: await multipart.arrayBuffer(),
  });
  assert.equal(uploaded.status, 200, await uploaded.clone().text());
  const { imageUrl } = await uploaded.json();
  const photo = await api.fetch(new URL(imageUrl).pathname);
  assert.match(photo.headers.get("Cache-Control"), /^public, max-age=/);
  assert.ok(photo.headers.get("ETag"));
  assert.deepEqual(
    Buffer.from(await photo.arrayBuffer()),
    Buffer.from(jpegData)
  );
  const queued = await DB.prepare(
    "SELECT count(*) n FROM order_mail WHERE order_id=?"
  )
    .bind(orderId)
    .first("n");
  assert.equal(queued, 4);
  const verifier = Buffer.from(
    "fixed synthetic verifier for flow tests"
  ).toString("base64url");
  const hash = (v) => createHash("sha256").update(v).digest("base64url");
  const start = await postJson(
    "/auth/google/start",
    { platform: "android", challenge: hash(verifier) },
    null
  );
  const { state, url } = await start.json();
  assert.ok(url.startsWith("https://accounts.google.com/"));
  const code = "synthetic-handoff";
  await DB.prepare(
    "UPDATE google_flows SET status='ready',identity=?,handoff=? WHERE id=?"
  )
    .bind(
      JSON.stringify({
        sub: "test-sub",
        email: "google@example.com",
        firstName: "Test",
        lastName: "User",
      }),
      hash(code),
      state
    )
    .run();
  const complete = () =>
    postJson("/auth/google/complete", { verifier, state, code });
  assert.equal((await complete()).status, 200);
  assert.equal((await complete()).status, 400);
  const setRules = (path, rules, revision, headers = auth) => api.fetch(path, {
    method: "PUT",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ rules, revision }),
  });
  const zones = [
    { prefix: "110", label: "Delhi", minDays: 2, maxDays: 4, fee: 90 },
    { prefix: "110001", label: "Central Delhi", minDays: 1, maxDays: 2, fee: 75 },
  ];
  assert.equal((await setRules("/admin/delivery", zones, 0, otherHeaders)).status, 403);
  assert.equal((await setRules("/admin/delivery", zones, 0)).status, 200);
  assert.equal((await setRules("/admin/delivery", zones, 0)).status, 409);
  assert.equal((await setRules("/admin/offers", [
    { id: "free", title: "Free delivery", minimum: 2000, type: "free_delivery", active: true },
  ], 0)).status, 200);
  const quote = (pin, subtotal) => api.fetch(`/delivery/quote?pin=${pin}&subtotal=${subtotal}`).then(res => res.json());
  const exact = await quote("110001", 1999.99);
  assert.deepEqual([exact.zone, exact.minDays, exact.maxDays, exact.deliveryFee], ["Central Delhi", 1, 1, 75]);
  assert.equal((await quote("110002", 1999.99)).deliveryFee, 90);
  assert.equal((await quote("110001", 2000)).deliveryFee, 0);
  for (const [pin, days] of [["110002", 1], ["201301", 2], ["302001", 3]]) {
    const prefix = await quote(pin, 900);
    assert.deepEqual([prefix.serviceable, prefix.minDays, prefix.maxDays], [true, days, days]);
  }
  assert.equal((await quote("400001", 2000)).serviceable, false);
  assert.equal((await api.fetch("/delivery/quote?pin=11001&subtotal=900")).status, 400);
  const addonProduct = await postJson("/products/create", {
    name: "Sweetener add-ons", category: "laddu", price: 1000, imageUrl: "/example.jpg",
    sweetenerAddOns: { jaggery: 30, honey: 70 },
    weight: "Box of 9", packSizes: [{ id: "sixteen", label: "Box of 16", price: 1300 }],
    invoiceTax: { hsn: "17049020", gstRate: 5 },
  }, session);
  assert.equal(addonProduct.status, 201, await addonProduct.clone().text());
  const { product: addon } = await addonProduct.json();
  assert.deepEqual(addon.sweetenerPrices, { standard: 1000, jaggery: 1030, honey: 1070 });
  const absolutePrices = await postJson("/products/create", {
    name: "Sweeteners with full prices", category: "laddu", price: 1000, imageUrl: "/example.jpg",
    weight: "Box of 9",
    sweetenerPrices: { standard: 1000, jaggery: 1030, honey: 1070 },
  }, session);
  assert.equal(absolutePrices.status, 201, await absolutePrices.clone().text());
  assert.deepEqual((await absolutePrices.json()).product.sweetenerPrices, addon.sweetenerPrices);
  const sizeItems = [
    { productId: addon.id, quantity: 1, sweetener: "honey" },
    { productId: addon.id, packId: "sixteen", quantity: 1, sweetener: "honey" },
  ];
  const sizedCart = await api.fetch("/cart/" + user.id, {
    method: "PUT", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify({ items: sizeItems }),
  });
  assert.equal(sizedCart.status, 200, await sizedCart.clone().text());
  const { items: sizedLines } = await (await api.fetch("/cart/" + user.id, { headers: auth })).json();
  assert.deepEqual(sizedLines.map(line => line.price), [1070, 1370]);
  assert.notEqual(sizedLines[0].id, sizedLines[1].id);
  assert.match(sizedLines[1].name, /\(Box of 16\)$/);
  const withSizes = {
    ...order, requestId: randomUUID(), totalAmount: 2562,
    shippingDetails: { ...order.shippingDetails, postalCode: "110001" }, items: sizeItems,
  };
  const cartQuote = await (await postJson("/checkout/quote", { ...checkoutInput, items: sizeItems }, session)).json();
  assert.equal(cartQuote.totalPaise, 256200);
  assert.equal((await postJson("/create-order", { ...withSizes, items: [{ ...sizeItems[1], packId: "removed" }] }, session)).status, 400);
  const sizedOrder = await postJson("/create-order", withSizes, session);
  assert.equal(sizedOrder.status, 201, await sizedOrder.clone().text());
  const { orderId: sizedId } = await sizedOrder.json();
  const { order: sizedSnapshot } = await (await api.fetch("/orders/" + sizedId, { headers: auth })).json();
  assert.equal(sizedSnapshot.items[1].packId, "sixteen");
  assert.deepEqual(sizedSnapshot.items.map(item => item.boxSize), [9, 16]);
  assert.match(sizedSnapshot.items[1].name, /\(Box of 16\)$/);
  assert.deepEqual(sizedSnapshot.items[1].invoiceTax, { hsn: "17049020", gstRate: 5 });
  const changedTax = await api.fetch("/products/edit/" + addon.id, {
    method: "PUT", headers: { ...auth, "Content-Type": "application/json" },
    body: JSON.stringify({ invoiceTax: { hsn: "17049020", gstRate: 0 } }),
  });
  assert.equal(changedTax.status, 200);
  assert.equal((await changedTax.json()).product.invoiceTax.gstRate, 0);
  const storedInvoice = await DB.prepare("SELECT snapshot FROM invoices WHERE order_id=?").bind(sizedId).first("snapshot");
  assert.equal(JSON.parse(storedInvoice).items[1].invoiceTax.gstRate, 5);
  const sizedReorder = await postJson("/orders/" + sizedId + "/reorder", { requestId: randomUUID() }, session);
  assert.equal(sizedReorder.status, 200);
  assert.ok((await sizedReorder.json()).items.some(line => line.packId === "sixteen" && line.price === 1370));
  const pricedOrder = {
    ...order, requestId: randomUUID(), totalAmount: 1145,
    shippingDetails: { ...order.shippingDetails, postalCode: "110001" },
    items: [{ productId: addon.id, quantity: 1, sweetener: "honey" }],
  };
  assert.equal((await postJson("/create-order", { ...pricedOrder, totalAmount: 1070 }, session)).status, 409);
  const placed = await postJson("/create-order", pricedOrder, session);
  assert.equal(placed.status, 201, await placed.clone().text());
  const { orderId: pricedId } = await placed.json();
  const pdfPath = "/generate-invoice?orderId=" + pricedId;
  const archived = await api.fetch(pdfPath, { headers: auth });
  assert.equal(archived.status, 200);
  const archivedBytes = Buffer.from(await archived.arrayBuffer());
  const deleteOrder = headers => api.fetch("/orders/" + pricedId, { method: "DELETE", headers });
  assert.equal((await deleteOrder(otherHeaders)).status, 403);
  assert.equal((await deleteOrder(auth)).status, 200);
  assert.equal((await api.fetch("/orders/" + pricedId, { headers: auth })).status, 404);
  assert.equal((await postJson("/create-order", pricedOrder, session)).status, 409);
  assert.deepEqual(Buffer.from(await (await api.fetch(pdfPath, { headers: auth })).arrayBuffer()), archivedBytes);
  console.log("Delivery rules, offers, pack sizes, sweetener add-ons, and order deletion passed");
  const resetCode = "synthetic-reset";
  await DB.prepare("INSERT INTO password_resets VALUES (?,?,unixepoch())")
    .bind(other.user.id, createHash("sha256").update(resetCode).digest("hex"))
    .run();
  const reset = () =>
    postJson("/reset-password", {
      token: other.user.id + "." + resetCode,
      password: "updated-password",
    });
  assert.equal((await reset()).status, 200);
  assert.equal((await reset()).status, 400);
  assert.equal(
    (await api.fetch("/profile", { headers: otherHeaders })).status,
    401
  );
  console.log(
    "Reorder replay, ownership, catalog mutations, R2 photo, custom box, outbox, reset and one-time Google handoff passed"
  );
  const diag = harness.getWorker("laddu-zabardast-runtime-check");
  const post = (path, body) =>
    diag.fetch(path, {
      method: "POST",
      headers: { Authorization: "Bearer " + token },
      body,
    });
  assert.equal((await diag.fetch("/password/create")).status, 404);
  assert.equal((await (await post("/password/verify")).json()).verified, true);
  assert.equal((await (await post("/password/create")).json()).cost, 10);
  const invoice = new Uint8Array(await (await post("/invoice")).arrayBuffer());
  assert.equal((await PDFDocument.load(invoice)).getPageCount(), 1);
  const archive = await (await post("/export", invoice)).json();
  assert.ok(archive.archiveBytes > invoice.length * 30);
  const side = 1800;
  const sample = jpeg.encode(
    { width: side, height: side, data: Buffer.alloc(side * side * 4, 255) },
    82
  );
  assert.ok((await (await post("/photo", sample.data)).json()).jpegBytes > 0);
  console.log(
    "Password create/verify, sample PDF, 30-invoice export, and JPEG resize passed"
  );
} finally {
  await harness.close();
}
