import { type Env, payload, RequestError, str } from "./common";
import { priceItems } from "./cart-pricing";
import { orderItemQuantity } from "./order-item-validation";
import type { Line, Order } from "./shopping-models";

const MAX_CART_ATTEMPTS = 3;

export async function reorder(request: Request, env: Env, userId: string, order: Order) {
  if (order.userId !== userId)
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
    .bind(userId)
    .run();
  const skipped: string[] = [];
  const added = await priceItems(env, order.items, skipped);
  for (let attempt = 0; attempt < MAX_CART_ATTEMPTS; attempt++) {
    const saved = await env.DB.prepare(
      "SELECT order_id,receipt FROM reorders WHERE user_id=? AND request_id=?"
    )
      .bind(userId, requestId)
      .first<{ order_id: string; receipt: string }>();
    const raw = await env.DB.prepare(
      "SELECT items FROM carts WHERE user_id=?"
    )
      .bind(userId)
      .first<string>("items");
    const items: Line[] = JSON.parse(raw!);
    if (saved) {
      if (saved.order_id !== order.id)
        throw new RequestError("duplicate reorder request", 409);
      return Response.json({ ...JSON.parse(saved.receipt), items });
    }
    for (const line of added) {
      const found = items.find((existing) => existing.id === line.id);
      if (found) found.quantity = orderItemQuantity(found.quantity + line.quantity);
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
        userId,
        requestId,
        order.id,
        JSON.stringify(receipt),
        userId,
        raw
      ),
      env.DB.prepare(
        "UPDATE carts SET items=? WHERE user_id=? AND changes()=1"
      ).bind(JSON.stringify(items), userId),
    ]);
    if (write.meta.changes) return Response.json({ ...receipt, items });
  }
  throw new RequestError("cart changed, try again", 409);
}
