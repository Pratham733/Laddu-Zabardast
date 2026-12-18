import type { Order, Product } from "@/models";
import { isPaid, orderStatus } from "@/lib/store-display";

export const salesCategories = ["laddu", "pickle", "gift", "other"] as const;
export type SalesCategory = (typeof salesCategories)[number];
interface MonthlySales {
  key: string;
  label: string;
  total: number;
  categories: Record<SalesCategory, number>;
}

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
const monthKey = /^\d{4}-(0[1-9]|1[0-2])$/;

export function defaultSalesMonthRange(now = new Date()) {
  const through = indiaMonth.format(now);
  const start = new Date(`${through}-01T00:00:00Z`);
  start.setUTCMonth(start.getUTCMonth() - numberOfMonths + 1);
  return { from: start.toISOString().slice(0, 7), through };
}

export function validSalesMonthRange(from: string, through: string, latestMonth: string) {
  return monthKey.test(from) && monthKey.test(through) && from <= through && through <= latestMonth;
}

function salesCategory(category?: string): SalesCategory {
  return category === "laddu" || category === "pickle" || category === "gift" ? category : "other";
}

export function calculateSalesAnalytics(orders: Order[], products: Product[], from: string, through: string) {
  const catalog = new Map(products.flatMap(product => product.id ? [[product.id, product] as const] : []));
  const monthByKey = new Map<string, MonthlySales>();
  const month = new Date(`${from}-01T00:00:00Z`);
  const end = new Date(`${through}-01T00:00:00Z`);
  while (month <= end) {
    const entry = {
      key: month.toISOString().slice(0, 7),
      label: monthLabel.format(month),
      total: 0,
      categories: { laddu: 0, pickle: 0, gift: 0, other: 0 },
    };
    monthByKey.set(entry.key, entry);
    month.setUTCMonth(month.getUTCMonth() + 1);
  }
  const salesByProduct = new Map<string, { id: string; name: string; units: number }>();

  for (const order of orders) {
    if (!isPaid(order) || orderStatus(order) === "cancelled") continue;
    const date = new Date(order.createdAt || order.date || "");
    const period = Number.isNaN(date.getTime()) ? undefined : monthByKey.get(indiaMonth.format(date));
    if (!period) continue;

    for (const item of order.items ?? []) {
      if (!Number.isSafeInteger(item.quantity) || item.quantity < 1) continue;

      const productId = item.productId || item.id?.split(":")[0];
      const product = productId ? catalog.get(productId) : undefined;
      const name = item.box ? `Custom Laddu Box (Box of ${item.box.size})` : product?.name || item.name;
      const key = item.box ? `box:${item.box.size}` : productId ? `product:${productId}` : `name:${name.toLowerCase()}`;
      const tally = salesByProduct.get(key);
      if (tally) tally.units += item.quantity;
      else salesByProduct.set(key, { id: key, name, units: item.quantity });

      if (Number.isFinite(item.price) && item.price >= 0) {
        const category = salesCategory(item.category || (item.box ? "laddu" : product?.category));
        const amount = Math.round(item.price * 100) * item.quantity;
        period.categories[category] += amount;
        period.total += amount;
      }
    }
  }

  return {
    months: [...monthByKey.values()],
    topProducts: [...salesByProduct.values()]
      .sort((a, b) => b.units - a.units || a.name.localeCompare(b.name))
      .slice(0, 5),
  };
}
