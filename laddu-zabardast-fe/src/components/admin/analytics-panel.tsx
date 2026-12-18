import Box from "@mui/material/Box";
import { ChevronDown } from "lucide-react";
import { useMemo } from "react";
import { layoutMedia } from "@/constants/layout";
import type { Order, Product } from "@/models";
import { calculateSalesAnalytics, salesCategories, type SalesCategory } from "@/lib/sales-analytics";
import { formatMoney } from "@/lib/store-display";

const categories: Record<SalesCategory, { label: string; color: string }> = {
  laddu: { label: "Laddus", color: "#d97706" },
  pickle: { label: "Pickles", color: "#15803d" },
  gift: { label: "Gift boxes", color: "#a8554a" },
  other: { label: "Other", color: "#64748b" },
};

export function AnalyticsPanel({ orders, products }: { orders: Order[]; products: Product[] }) {
  const { months, topProducts } = useMemo(() => calculateSalesAnalytics(orders, products), [orders, products]);
  const maximum = Math.max(...months.map(month => month.total));
  const visibleCategories = salesCategories.filter(category => months.some(month => month.categories[category] > 0));

  return <Box sx={{ display: "grid", gap: "1.5rem", [layoutMedia.lg]: { gridTemplateColumns: "minmax(0, 2fr) minmax(0, 1fr)" } }}>
    <section aria-labelledby="monthly-sales-title" className="min-w-0 rounded-xl border bg-card p-4 sm:p-6">
      <h2 id="monthly-sales-title" className="text-lg font-semibold">Monthly sales</h2>
      <p className="mt-1 text-sm text-muted-foreground">Last 12 months of paid product sales, grouped by order date.</p>
      {maximum === 0 ? <p className="mt-4 text-sm text-muted-foreground">No paid product sales in this period.</p> : <>
        <ul aria-label="Product categories" className="my-4 flex flex-wrap gap-x-4 gap-y-2">
          {visibleCategories.map(category => <li key={category} className="flex items-center gap-2 text-sm">
            <span aria-hidden="true" className="h-3 w-3 rounded-sm" style={{ backgroundColor: categories[category].color }} />
            {categories[category].label}
          </li>)}
        </ul>
        <ul aria-label="Monthly sales by category" className="divide-y">
          {months.map(month => <li key={month.key}>
            <details className="group">
              <summary className="grid min-h-11 cursor-pointer list-none grid-cols-[3.5rem_minmax(0,1fr)_auto_1rem] items-center gap-2 text-sm [&::-webkit-details-marker]:hidden">
                <span>{month.label}</span>
                <Box aria-hidden="true" sx={{ display: "flex", height: "0.75rem", overflow: "hidden", borderRadius: "4px", backgroundColor: "hsl(var(--muted))" }}>
                  {visibleCategories.map(category => <span key={category} style={{
                    width: `${month.categories[category] / maximum * 100}%`,
                    backgroundColor: categories[category].color,
                  }} />)}
                </Box>
                <span className="text-right tabular-nums">{formatMoney(month.total / 100)}</span>
                <ChevronDown aria-hidden="true" className="h-4 w-4 text-muted-foreground group-open:rotate-180" />
              </summary>
              <dl className="space-y-1 pb-3 pl-2 text-sm">
                {visibleCategories.map(category => <Box key={category} sx={{ display: "flex", justifyContent: "space-between", gap: "0.5rem" }}>
                  <dt>{categories[category].label}</dt>
                  <dd className="tabular-nums">{formatMoney(month.categories[category] / 100)}</dd>
                </Box>)}
              </dl>
            </details>
          </li>)}
        </ul>
      </>}
    </section>

    <section aria-labelledby="top-products-title" className="min-w-0 self-start rounded-xl border bg-card p-4 sm:p-6">
      <h2 id="top-products-title" className="text-lg font-semibold">Top 5 products</h2>
      <p className="mt-1 text-sm text-muted-foreground">All-time units sold in paid orders.</p>
      {topProducts.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">No products sold yet.</p> :
        <ol className="mt-4 list-decimal divide-y pl-6">
          {topProducts.map(product => <li key={product.id} className="py-3 pl-1 text-sm">
            <Box sx={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: "0.75rem" }}>
              <span className="min-w-0 break-words font-medium">{product.name}</span>
              <span className="shrink-0 tabular-nums">{product.units.toLocaleString("en-IN")} {product.units === 1 ? "unit" : "units"}</span>
            </Box>
          </li>)}
        </ol>}
    </section>
  </Box>;
}
