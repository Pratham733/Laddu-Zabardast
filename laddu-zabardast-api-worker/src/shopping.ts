import { currentUser } from "./accounts";
import { type Env, payload, RequestError, str } from "./common";
import { createOrder, priceCheckout } from "./checkout";
import { mailJobs } from "./order-mail-queue";
import { reorder } from "./order-reorder";
import { savedList } from "./saved-shopping-lists";
import type { Order } from "./shopping-models";

const ORDER_STEPS = ["pending", "processing", "shipped", "delivered"];
const PAYMENT_STATUSES = ["pending", "paid", "completed", "failed"];
const MAIL_ORDER_STATUSES = ["delivered", "cancelled"];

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
  if (list) return savedList(request, env, user.id, list[1], list[2]);
  if (!detail && request.method === "POST") return createOrder(request, env, user);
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
    return reorder(request, env, user.id, order);
  }
  if (detail && !detail[2] && request.method === "GET")
    return Response.json({ order });
  const cancel = detail?.[2] === "cancel" && request.method === "POST";
  if (!cancel && (!admin || !["PUT", "PATCH"].includes(request.method)))
    throw new RequestError("access denied", 403);
  const next = cancel ? "cancelled" : str(body.orderStatus || body.status);
  const payment = str(body.paymentStatus);
  if (
    next &&
    next !== order.orderStatus &&
    !(next === "cancelled" && order.orderStatus === "pending") &&
    !(
      ORDER_STEPS.includes(order.orderStatus) &&
      ORDER_STEPS.indexOf(next) > ORDER_STEPS.indexOf(order.orderStatus)
    )
  )
    throw new RequestError("invalid order status transition");
  if (
    payment &&
    (!PAYMENT_STATUSES.includes(payment) ||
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
    ...(MAIL_ORDER_STATUSES.includes(next)
      ? mailJobs(env, order, next)
      : []),
  ]);
  if (!saved.meta.changes)
    throw new RequestError("order changed, refresh and retry", 409);
  return Response.json({ message: "Order updated successfully" });
}
