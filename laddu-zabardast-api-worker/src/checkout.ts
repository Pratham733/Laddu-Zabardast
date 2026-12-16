import { digest, type Env, payload, RequestError, str } from "./common";
import { deliveryQuote } from "./delivery";
import { priceItems } from "./cart-pricing";
import { mailJobs } from "./order-mail-queue";
import { orderItemRecord } from "./order-item-validation";
import { pinStateOptions, stateForAddress, stateMatchesPin } from "../../laddu-zabardast-fe/src/lib/pin-state";
import type { Order } from "./shopping-models";
import { calculateCheckoutGST, gstStateCode } from "../../laddu-zabardast-fe/src/lib/invoice-gst";
import { ORDER_INSTRUCTIONS_LIMIT } from "../../laddu-zabardast-fe/src/constants/delivery";

const INDIA_UTC_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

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

export async function priceCheckout(env: Env, selection: unknown, pin: string, state: string) {
  if (!pinStateOptions(pin).length) throw new RequestError("Enter a recognised Indian PIN code");
  if (!stateMatchesPin(pin, state)) throw new RequestError("State must match the PIN code");
  const stateCode = gstStateCode(state)!;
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

export async function createOrder(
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
  const details = orderItemRecord(body.shippingDetails);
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
  shipping.state = stateForAddress(shipping.postalCode || shipping.zip, shipping.state);
  if (!quote.serviceable) throw new RequestError("Delivery is unavailable for this PIN code");
  const { gstPaise, totalPaise: cents } = quote;
  if (cents !== Math.round(Number(body.totalAmount) * 100))
    throw new RequestError("The order total changed. Check your cart and delivery estimate before placing the order.", 409);
  const instructions = str(body.instructions);
  if ([...instructions].length > ORDER_INSTRUCTIONS_LIMIT)
    throw new RequestError(`order instructions must be at most ${ORDER_INSTRUCTIONS_LIMIT} characters`);
  const method = str(body.paymentMethod).toLowerCase() || "cod";
  if (!["cash", "cod", "upi"].includes(method))
    throw new RequestError("unsupported payment method");
  const now = new Date();
  const day = new Date(now.getTime() + INDIA_UTC_OFFSET_MS)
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
