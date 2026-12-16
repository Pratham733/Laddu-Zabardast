import { type Env, payload, RequestError, str } from "./common";
import { priceItems } from "./cart-pricing";
import { orderItemRecord } from "./order-item-validation";

export async function savedList(request: Request, env: Env, userId: string, type: string, accountId: string) {
  if (accountId !== userId)
    throw new RequestError("account does not match request", 403);
  const cart = type === "cart";
  const table = cart ? "carts" : "wishlists";
  const field = cart ? "items" : "wishlist";
  if (request.method === "GET") {
    const saved = await env.DB.prepare(
      "SELECT items FROM " + table + " WHERE user_id=?"
    )
      .bind(userId)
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
    items.some((item) => !str(orderItemRecord(item).id || orderItemRecord(item)._id))
  )
    throw new RequestError("empty product id");
  const result = cart ? await priceItems(env, items) : items;
  await env.DB.prepare(
    "INSERT INTO " +
      table +
      " VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET items=excluded.items"
  )
    .bind(userId, JSON.stringify(result))
    .run();
  return Response.json({ [field]: result, success: true });
}
