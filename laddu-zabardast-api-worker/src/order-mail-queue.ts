import type { Env } from "./common";
import type { Order } from "./shopping-models";

export function mailJobs(env: Env, order: Order, event: string) {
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
