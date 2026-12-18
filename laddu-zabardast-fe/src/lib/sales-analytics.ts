import type { Order, Product } from "@/models";
import { isPaid, orderStatus } from "@/lib/store-display";

export const salesCategories = ["laddu", "pickle", "gift", "other"] as const;
export type SalesCategory = (typeof salesCategories)[number];

const indiaMonth = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
});
const monthLabel = new Intl.DateTimeFormat("en-IN", {
  timeZone: "UTC",
  month: "short",
  year: "2-digit",
});
const numberOfMonths = 12;

function salesCategory(category?: string): SalesCategory {
  return category === "laddu" || category === "pickle" || category === "gift" ? category : "other";
}

export function calculateSalesAnalytics(orders: Order[], products: Product[], now = new Date()) {
  const catalog = new Map(products.flatMap(product => product.id ? [[product.id, product] as const] : []));
  const [year, month] = indiaMonth.format(now).split("-").map(Number);
  const months = Array.from({ length: numberOfMonths }, (_, index) => {
    const date = new Date(Date.UTC(year, month - numberOfMonths + index, 1));
    return {
      key: date.toISOString().slice(0, 7),
      label: monthLabel.format(date),
      total: 0,
      categories: { laddu: 0, pickle: 0, gift: 0, other: 0 },
    };
  });
  const monthByKey = new Map(months.map(entry => [entry.key, entry]));
  const salesByProduct = new Map<string, { id: string; name: string; units: number }>();

  for (const order of orders) {
    if (!isPaid(order) || orderStatus(order) === "cancelled") continue;
    const date = new Date(order.createdAt || order.date || "");
    const period = Number.isNaN(date.getTime()) ? undefined : monthByKey.get(indiaMonth.format(date));

    for (const item of order.items ?? []) {
      if (!Number.isSafeInteger(item.quantity) || item.quantity < 1) continue;

      const productId = item.productId || item.id?.split(":")[0];
      const product = productId ? catalog.get(productId) : undefined;
      const name = item.box ? `Custom Laddu Box (Box of ${item.box.size})` : product?.name || item.name;
      const key = item.box ? `box:${item.box.size}` : productId ? `product:${productId}` : `name:${name.toLowerCase()}`;
      const tally = salesByProduct.get(key);
      if (tally) tally.units += item.quantity;
      else salesByProduct.set(key, { id: key, name, units: item.quantity });

      if (period && Number.isFinite(item.price) && item.price >= 0) {
        const category = salesCategory(item.category || (item.box ? "laddu" : product?.category));
        const amount = Math.round(item.price * 100) * item.quantity;
        period.categories[category] += amount;
        period.total += amount;
      }
    }
  }

  return {
    months,
    topProducts: [...salesByProduct.values()]
      .sort((a, b) => b.units - a.units || a.name.localeCompare(b.name))
      .slice(0, 5),
  };
}
