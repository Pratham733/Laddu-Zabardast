import { currentUser } from "./accounts";
import { digest, Env, payload, RequestError, str } from "./common";
import { deliveryQuote, pinPattern } from "./delivery";
import { customBoxInvoiceTax, type InvoiceTax } from "./invoice-tax";
import { calculateCheckoutGST, gstStateCode, invoiceTaxForProduct } from "../../laddu-zabardast-fe/src/lib/invoice-gst";
import { getLadduBoxPack, ladduPiecesInPaise, LADDU_BOX_VARIETY_LIMIT } from "../../laddu-zabardast-fe/src/lib/laddu-box-pricing";

export interface Product {
  id: string;
  name: string;
  price: number;
  category: string;
  imageUrl: string;
  description: string;
  available: boolean;
  weight?: string;
  sweetenerPrices?: Record<string, number>;
  sweetenerAddOns?: Record<string, number>;
  packSizes?: { id: string; label: string; price: number }[];
  invoiceTax?: InvoiceTax;
}
type BoxItem = { productId: string; quantity: number; name: string };
export interface Line {
  id: string;
  quantity: number;
  price: number;
  name: string;
  productId?: string;
  invoiceTax?: InvoiceTax;
  packId?: string;
  packUnavailable?: boolean;
  imageUrl?: string;
  description?: string;
  category?: string;
  sweetener?: string;
  sweetenerPrices?: Record<string, number>;
  sweetenerAddOns?: Record<string, number>;
  sweetenerUnavailable?: boolean;
  box?: { size: number; items: BoxItem[] };
}

function object(val: unknown): Record<string, unknown> {
  if (!val || typeof val !== "object" || Array.isArray(val))
    throw new RequestError("invalid item");
  return val as Record<string, unknown>;
}

function quantity(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0)
    throw new RequestError("invalid quantity");
  return value;
}

export async function priceItems(
  env: Env,
  items: unknown,
  skipped?: string[],
  refresh = false
): Promise<Line[]> {
  if (!Array.isArray(items)) throw new RequestError("items must be an array");
  const inputs = items.map(object);
  const ids = new Set<string>();
  for (const input of inputs) {
    if (input.box) {
      const box = object(input.box);
      if ((box.size === 9 || box.size === 16) && Array.isArray(box.items) && box.items.length <= LADDU_BOX_VARIETY_LIMIT[box.size]) {
        for (const component of box.items) {
          if (component && typeof component === "object") ids.add(str(component.productId));
        }
      }
    } else ids.add(str(input.productId || input.id));
  }
  const { results } = await env.DB.prepare(
    "SELECT packet FROM products WHERE id IN (SELECT value FROM json_each(?))"
  )
    .bind(JSON.stringify([...ids]))
    .all<{ packet: string }>();
  const catalog = new Map<string, Product>();
  for (const row of results) {
    const product: Product = JSON.parse(row.packet);
    if (product.available) catalog.set(product.id, product);
  }
  const priced: Line[] = [];
  for (const input of inputs) {
    try {
      const count = quantity(input.quantity);
      if (input.box) {
        if (input.productId || input.sweetener || input.packId)
          throw new RequestError("invalid custom box line");
        const selection = object(input.box);
        const size = selection.size;
        if ((size !== 9 && size !== 16) || !Array.isArray(selection.items)) {
          throw new RequestError("Choose a box of 9 or 16 laddus");
        }
        const limit = LADDU_BOX_VARIETY_LIMIT[size];
        if (selection.items.length > limit) {
          throw new RequestError(`Choose at most ${limit} types for a box of ${size}`);
        }
        const components: BoxItem[] = [];
        let cents = 0;
        let remaining: number = size;
        for (const raw of selection.items) {
          const component = object(raw);
          const product = catalog.get(str(component.productId));
          const pack = product && getLadduBoxPack(product, size);
          if (!product || !pack) throw new RequestError("Choose available laddus sold by the box");
          if (components.some((c) => c.productId === product.id))
            throw new RequestError("duplicate box component");
          const amount = quantity(component.quantity);
          if (amount > remaining) throw new RequestError("fill the box to the selected size");
          remaining -= amount;
          components.push({
            productId: product.id,
            name: product.name,
            quantity: amount,
          });
          cents += ladduPiecesInPaise(pack, amount);
        }
        if (remaining !== 0)
          throw new RequestError("fill the box to the selected size");
        components.sort((a, b) => (a.productId < b.productId ? -1 : 1));
        const key =
          size +
          ";" +
          components
            .map(
              (c) =>
                new TextEncoder().encode(c.productId).length +
                ":" +
                c.productId +
                ":" +
                c.quantity +
                ";"
            )
            .join("");
        priced.push({
          id: "box-" + (await digest(key)),
          quantity: count,
          price: cents / 100,
          category: "laddu",
          name: "Custom Laddu Box (" + size + ")",
          invoiceTax: customBoxInvoiceTax(env),
          box: { size, items: components },
        });
        continue;
      }
      const product = catalog.get(str(input.productId || input.id));
      if (!product) throw new RequestError("product unavailable");
      const packId = str(input.packId);
      const pack = product.packSizes?.find(size => size.id === packId);
      const packUnavailable = Boolean(packId && !pack);
      if (packUnavailable && !refresh) throw new RequestError("selected size unavailable");
      const defaultSweetener = product.sweetenerPrices?.standard === undefined ? "jaggery" : "standard";
      const choice =
        str(input.sweetener) || (product.category === "laddu" ? defaultSweetener : "");
      const prices =
        product.category === "laddu"
          ? { [defaultSweetener]: product.price, ...product.sweetenerPrices }
          : undefined;
      if (pack && prices) {
        const offset = Math.round(pack.price * 100) - Math.round(prices[defaultSweetener] * 100);
        for (const key of Object.keys(prices)) prices[key] = (Math.round(prices[key] * 100) + offset) / 100;
      }
      let price = choice
        ? prices && Object.hasOwn(prices, choice) ? prices[choice] : undefined
        : pack?.price ?? product.price;
      const unavailable = !!(refresh && choice && price === undefined);
      if ((unavailable || packUnavailable) && typeof input.price === "number") price = input.price;
      if (typeof price !== "number" || !Number.isFinite(price) || price <= 0)
        throw new RequestError("selected option unavailable");
      priced.push({
        id: product.id + (packId ? ":pack:" + packId : "") + (choice && choice !== "jaggery" ? ":" + choice : ""),
        productId: product.id,
        invoiceTax: invoiceTaxForProduct(product.invoiceTax, product.category),
        packId: packId || undefined,
        packUnavailable: packUnavailable || undefined,
        quantity: count,
        name: pack ? `${product.name} (${pack.label})` : packUnavailable ? str(input.name) || product.name : product.name,
        price,
        imageUrl: product.imageUrl,
        category: product.category,
        description: product.description,
        sweetener: choice || undefined,
        sweetenerPrices: prices,
        sweetenerAddOns: product.sweetenerAddOns,
        sweetenerUnavailable: unavailable || undefined,
      });
    } catch (error) {
      if (!skipped || !(error instanceof RequestError)) throw error;
      skipped.push(str(input.name) || "Item from previous order");
    }
  }
  return priced;
}

export interface Order {
  id: string;
  _id: string;
  userId: string;
  email: string;
  items: Line[];
  totalAmount: number;
  taxExclusive?: boolean;
  gstAmount?: number;
  subtotal?: number;
  deliveryFee?: number;
  orderDiscount?: number;
  deliveryZone?: string | null;
  deliveryMinDays?: number | null;
  deliveryMaxDays?: number | null;
  offerTitle?: string | null;
  paymentMethod: string;
  paymentStatus: string;
  status: string;
  orderStatus: string;
  createdAt: string;
  date: string;
  instructions: string;
  shippingDetails: Record<string, string>;
}

function creationReply(order: Order, status: number) {
  return Response.json(
    {
      order,
      orderId: order.id,
      success: true,
      message: "Order placed successfully",
    },
    { status }
  );
}

async function priceCheckout(env: Env, selection: unknown, pin: string, state: string) {
  const stateCode = gstStateCode(state);
  if (!stateCode) throw new RequestError("Enter a valid Indian delivery state for GST");
  if (!pinPattern.test(pin)) throw new RequestError("Enter a valid six-digit Indian PIN code");
  const items = await priceItems(env, selection);
  const lineTotalsPaise = items.map(item => Math.round(item.price * 100) * item.quantity);
  const subtotal = lineTotalsPaise.reduce((sum, amount) => sum + amount, 0);
  if (!items.length || !Number.isSafeInteger(subtotal) || subtotal <= 0) {
    throw new RequestError("Check your cart before placing the order");
  }
  const delivery = await deliveryQuote(env, pin, subtotal);
  const gst = calculateCheckoutGST(items, stateCode, delivery.deliveryFee, delivery.orderDiscount);
  if (!Number.isSafeInteger(gst.totalPaise) || gst.totalPaise <= 0) throw new RequestError("Invalid checkout total");
  return { items, quote: { ...delivery, ...gst, lineTotalsPaise, subtotal: subtotal / 100 } };
}

async function create(
  request: Request,
  env: Env,
  user: { id: string; email: string }
) {
  const body = await payload(request);
  const key =
    str(body.requestId) ||
    request.headers.get("Idempotency-Key") ||
    crypto.randomUUID();
  const hash = await digest(JSON.stringify(body));
  const lookup = env.DB.prepare(
    "SELECT packet,request_hash,deleted_at FROM orders WHERE user_id=? AND request_id=?"
  ).bind(user.id, key);
  const existing = async () => {
    const row = await lookup.first<{ packet: string; request_hash: string; deleted_at: string | null }>();
    if (!row) return;
    if (row.deleted_at) throw new RequestError("this order was deleted", 409);
    if (row.request_hash !== hash)
      throw new RequestError("request ID was already used", 409);
    return creationReply(JSON.parse(row.packet), 200);
  };
  const previous = await existing();
  if (previous) return previous;
  const details = object(body.shippingDetails);
  const shipping = Object.fromEntries(
    [
      "name",
      "email",
      "phone",
      "address",
      "street",
      "city",
      "state",
      "postalCode",
      "zip",
      "country",
    ].map((k) => [k, str(details[k])])
  );
  if (
    !shipping.name ||
    !shipping.city ||
    !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(shipping.email)
  )
    throw new RequestError("invalid shipping details");
  const { items, quote } = await priceCheckout(env, body.items, shipping.postalCode || shipping.zip, shipping.state);
  if (!quote.serviceable) throw new RequestError("Delivery is unavailable for this PIN code");
  const { gstPaise, totalPaise: cents } = quote;
  if (cents !== Math.round(Number(body.totalAmount) * 100))
    throw new RequestError("The order total changed. Check your cart and delivery estimate before placing the order.", 409);
  const instructions = str(body.instructions);
  if ([...instructions].length > 500)
    throw new RequestError("order instructions must be at most 500 characters");
  const method = str(body.paymentMethod).toLowerCase() || "cod";
  if (!["cash", "cod", "upi"].includes(method))
    throw new RequestError("unsupported payment method");
  const now = new Date();
  const day = new Date(now.getTime() + 19800000)
    .toISOString()
    .slice(0, 10)
    .replaceAll("-", "");
  const id = crypto.randomUUID();
  const order: Order = {
    id,
    _id: id,
    userId: user.id,
    email: user.email,
    items,
    totalAmount: cents / 100,
    taxExclusive: true,
    gstAmount: gstPaise / 100,
    subtotal: quote.subtotal,
    deliveryFee: quote.deliveryFee,
    orderDiscount: quote.orderDiscount,
    deliveryZone: quote.zone,
    deliveryMinDays: quote.minDays,
    deliveryMaxDays: quote.maxDays,
    offerTitle: quote.offerTitle,
    paymentMethod: method,
    paymentStatus: "pending",
    status: "pending",
    orderStatus: "pending",
    createdAt: now.toISOString(),
    date: now.toISOString(),
    instructions,
    shippingDetails: shipping,
  };
  const statements = [
    env.DB.prepare("INSERT INTO orders (id,user_id,request_id,request_hash,packet) VALUES (?,?,?,?,?)").bind(
      id,
      user.id,
      key,
      hash,
      JSON.stringify(order)
    ),
    env.DB.prepare(
      "INSERT INTO invoices SELECT ?,?,?,coalesce(max(serial),0)+1,?,?,?,? FROM invoices WHERE day=?"
    ).bind(
      id,
      user.id,
      day,
      order.createdAt,
      shipping.name,
      cents,
      JSON.stringify(order),
      day
    ),
    ...mailJobs(env, order, "confirmed"),
  ];
  try {
    await env.DB.batch(statements);
  } catch (error) {
    const replay = await existing();
    if (replay) return replay;
    throw error;
  }
  return creationReply(order, 201);
}

function mailJobs(env: Env, order: Order, event: string) {
  const recipients = [
    ["customer", order.shippingDetails.email],
    ["admin", env.ORDER_EMAIL_ADMIN || env.STORE_CONTACT_EMAIL],
  ];
  return recipients
    .filter(([, to]) => !!to)
    .map(([kind, to]) =>
      env.DB.prepare(
        "INSERT OR IGNORE INTO order_mail(order_id,event,kind,recipient) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM orders WHERE id=? AND deleted_at IS NULL AND (?='confirmed' OR json_extract(packet,'$.orderStatus')=?))"
      ).bind(order.id, event, kind, to, order.id, event, event)
    );
}

export async function shoppingRoute(
  request: Request,
  env: Env,
  path: string
): Promise<Response | undefined> {
  const list = /^\/(cart|wishlist)\/([^/]+)$/.exec(path);
  const detail = /^\/orders\/([^/]+)(?:\/(cancel|reorder))?$/.exec(path);
  if (!list && !detail && !["/orders", "/create-order", "/checkout/quote"].includes(path)) return;
  const user = await currentUser(request, env);
  if (path === "/checkout/quote") {
    if (request.method !== "POST") throw new RequestError("Method not allowed", 405);
    const body = await payload(request, 64_000);
    const { quote } = await priceCheckout(env, body.items, str(body.pin), str(body.state));
    return Response.json(quote);
  }
  if (list) {
    if (list[2] !== user.id)
      throw new RequestError("account does not match request", 403);
    const cart = list[1] === "cart";
    const table = cart ? "carts" : "wishlists";
    const field = cart ? "items" : "wishlist";
    if (request.method === "GET") {
      const saved = await env.DB.prepare(
        "SELECT items FROM " + table + " WHERE user_id=?"
      )
        .bind(user.id)
        .first<string>("items");
      const existing = JSON.parse(saved || "[]");
      return Response.json({
        [field]: cart ? await priceItems(env, existing, [], true) : existing,
      });
    }
    if (request.method !== "PUT")
      throw new RequestError("method not allowed", 405);
    const { items } = await payload(request);
    if (!Array.isArray(items)) throw new RequestError("invalid items");
    if (
      !cart &&
      items.some((item) => !str(object(item).id || object(item)._id))
    )
      throw new RequestError("empty product id");
    const result = cart ? await priceItems(env, items) : items;
    await env.DB.prepare(
      "INSERT INTO " +
        table +
        " VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET items=excluded.items"
    )
      .bind(user.id, JSON.stringify(result))
      .run();
    return Response.json({ [field]: result, success: true });
  }
  if (!detail && request.method === "POST") return create(request, env, user);
  const admin = user.role === "admin";
  if (!detail && path === "/orders" && request.method === "GET") {
    const filter = new URL(request.url).searchParams.get("email");
    const rows = await env.DB.prepare(
      "SELECT packet FROM orders WHERE deleted_at IS NULL AND (? OR user_id=?) AND (? IS NULL OR json_extract(packet,'$.email')=?) ORDER BY rowid DESC"
    )
      .bind(
        admin ? 1 : 0,
        user.id,
        admin ? filter : null,
        admin ? filter : null
      )
      .all<{ packet: string }>();
    return Response.json({
      orders: rows.results.map((r) => JSON.parse(r.packet)),
    });
  }
  const body = ["PUT", "PATCH"].includes(request.method)
    ? await payload(request)
    : {};
  const id = detail?.[1] || str(body.orderId);
  if (request.method === "DELETE" && detail && !detail[2]) {
    if (!admin) throw new RequestError("admin access required", 403);
    await env.DB.batch([
      env.DB.prepare("UPDATE orders SET deleted_at=CURRENT_TIMESTAMP WHERE id=? AND deleted_at IS NULL").bind(id),
      env.DB.prepare("DELETE FROM order_mail WHERE order_id=? AND sent_at IS NULL").bind(id),
    ]);
    return Response.json({ message: "Order deleted successfully" });
  }
  const raw = await env.DB.prepare(
    "SELECT packet FROM orders WHERE id=? AND deleted_at IS NULL AND (? OR user_id=?)"
  )
    .bind(id, admin ? 1 : 0, user.id)
    .first<string>("packet");
  if (!raw) throw new RequestError("order not found", 404);
  const order: Order = JSON.parse(raw);
  if (detail?.[2] === "reorder" && request.method === "POST") {
    if (order.userId !== user.id)
      throw new RequestError("order not found", 404);
    const requestId = str((await payload(request)).requestId);
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        requestId
      )
    )
      throw new RequestError("invalid reorder request");
    await env.DB.prepare(
      "INSERT INTO carts VALUES (?,'[]') ON CONFLICT DO NOTHING"
    )
      .bind(user.id)
      .run();
    const skipped: string[] = [];
    const added = await priceItems(env, order.items, skipped);
    for (let attempt = 0; attempt < 3; attempt++) {
      const saved = await env.DB.prepare(
        "SELECT order_id,receipt FROM reorders WHERE user_id=? AND request_id=?"
      )
        .bind(user.id, requestId)
        .first<{ order_id: string; receipt: string }>();
      const raw = await env.DB.prepare(
        "SELECT items FROM carts WHERE user_id=?"
      )
        .bind(user.id)
        .first<string>("items");
      const items: Line[] = JSON.parse(raw!);
      if (saved) {
        if (saved.order_id !== order.id)
          throw new RequestError("duplicate reorder request", 409);
        return Response.json({ ...JSON.parse(saved.receipt), items });
      }
      for (const line of added) {
        const found = items.find((existing) => existing.id === line.id);
        if (found) found.quantity = quantity(found.quantity + line.quantity);
        else items.push({ ...line });
      }
      const receipt = {
        added: added.reduce((sum, line) => sum + line.quantity, 0),
        skipped,
      };
      const [write] = await env.DB.batch([
        env.DB.prepare(
          "INSERT OR IGNORE INTO reorders SELECT ?,?,?,? WHERE EXISTS (SELECT 1 FROM carts WHERE user_id=? AND items=?)"
        ).bind(
          user.id,
          requestId,
          order.id,
          JSON.stringify(receipt),
          user.id,
          raw
        ),
        env.DB.prepare(
          "UPDATE carts SET items=? WHERE user_id=? AND changes()=1"
        ).bind(JSON.stringify(items), user.id),
      ]);
      if (write.meta.changes) return Response.json({ ...receipt, items });
    }
    throw new RequestError("cart changed, try again", 409);
  }
  if (detail && !detail[2] && request.method === "GET")
    return Response.json({ order });
  const cancel = detail?.[2] === "cancel" && request.method === "POST";
  if (!cancel && (!admin || !["PUT", "PATCH"].includes(request.method)))
    throw new RequestError("access denied", 403);
  const next = cancel ? "cancelled" : str(body.orderStatus || body.status);
  const payment = str(body.paymentStatus);
  const steps = ["pending", "processing", "shipped", "delivered"];
  if (
    next &&
    next !== order.orderStatus &&
    !(next === "cancelled" && order.orderStatus === "pending") &&
    !(
      steps.includes(order.orderStatus) &&
      steps.indexOf(next) > steps.indexOf(order.orderStatus)
    )
  )
    throw new RequestError("invalid order status transition");
  if (
    payment &&
    (!["pending", "paid", "completed", "failed"].includes(payment) ||
      [next, order.orderStatus].includes("cancelled"))
  )
    throw new RequestError("invalid payment status");
  if (!next && !payment) throw new RequestError("no order update provided");
  order.status = order.orderStatus = next || order.orderStatus;
  order.paymentStatus = payment || order.paymentStatus;
  const [saved] = await env.DB.batch([
    env.DB.prepare("UPDATE orders SET packet=? WHERE id=? AND packet=? AND deleted_at IS NULL").bind(
      JSON.stringify(order),
      id,
      raw
    ),
    ...(["delivered", "cancelled"].includes(next)
      ? mailJobs(env, order, next)
      : []),
  ]);
  if (!saved.meta.changes)
    throw new RequestError("order changed, refresh and retry", 409);
  return Response.json({ message: "Order updated successfully" });
}
