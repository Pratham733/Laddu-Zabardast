import Box from "@mui/material/Box";
import { ChevronDown } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button-new";
import { Input } from "@/components/ui/input";
import { layoutMedia } from "@/constants/layout";
import type { Order, Product } from "@/models";
import { calculateSalesAnalytics, defaultSalesMonthRange, salesCategories, validSalesMonthRange, type SalesCategory } from "@/lib/sales-analytics";
import { formatMoney } from "@/lib/store-display";

const categories: Record<SalesCategory, { label: string; color: string }> = {
  laddu: { label: "Laddus", color: "#d97706" },
  pickle: { label: "Pickles", color: "#15803d" },
  gift: { label: "Gift boxes", color: "#a8554a" },
  other: { label: "Other", color: "#64748b" },
};

export function AnalyticsPanel({ orders, products }: { orders: Order[]; products: Product[] }) {
  const [defaultRange] = useState(defaultSalesMonthRange);
  const [{ from, through }, setRange] = useState(defaultRange);
  const validRange = validSalesMonthRange(from, through, defaultRange.through);

  return <Box sx={{ display: "grid", gap: "1.5rem" }}>
    <fieldset className="min-w-0 rounded-xl border bg-card px-4 pb-4 sm:px-6">
      <legend className="px-2 text-sm font-semibold">Sales period</legend>
      <Box sx={{ display: "flex", alignItems: "end", flexWrap: "wrap", gap: "0.75rem" }}>
        <label className="min-w-0 text-sm font-medium">
          From month
          <Input type="month" value={from} max={defaultRange.through} className="mt-1 min-h-11"
            aria-invalid={!validRange} aria-describedby={validRange ? undefined : "sales-period-error"}
            onChange={event => setRange({ from: event.target.value, through })} />
        </label>
        <label className="min-w-0 text-sm font-medium">
          Through month
          <Input type="month" value={through} max={defaultRange.through} className="mt-1 min-h-11"
            aria-invalid={!validRange} aria-describedby={validRange ? undefined : "sales-period-error"}
            onChange={event => setRange({ from, through: event.target.value })} />
        </label>
        <Button type="button" variant="outline" className="min-h-11" onClick={() => setRange(defaultRange)}>Last 12 months</Button>
      </Box>
      {!validRange && <p id="sales-period-error" role="alert" className="mt-2 text-sm text-destructive">
        Choose both months in order, ending by the current month.
      </p>}
    </fieldset>
    {validRange && <SalesReport orders={orders} products={products} from={from} through={through} />}
  </Box>;
}

function SalesReport({ orders, products, from, through }: { orders: Order[]; products: Product[]; from: string; through: string }) {
  const { months, topProducts } = useMemo(() => calculateSalesAnalytics(orders, products, from, through), [orders, products, from, through]);
  const maximum = Math.max(...months.map(month => month.total));
  const visibleCategories = salesCategories.filter(category => months.some(month => month.categories[category] > 0));

  return <Box sx={{ display: "grid", gap: "1.5rem", [layoutMedia.lg]: { gridTemplateColumns: "minmax(0, 2fr) minmax(0, 1fr)" } }}>
    <section aria-labelledby="monthly-sales-title" className="min-w-0 rounded-xl border bg-card p-4 sm:p-6">
      <h2 id="monthly-sales-title" className="text-lg font-semibold">Monthly sales</h2>
      <p className="mt-1 text-sm text-muted-foreground">Paid product sales by category, grouped by order date.</p>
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
      <p className="mt-1 text-sm text-muted-foreground">Units sold in paid orders during the selected period.</p>
      {topProducts.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">No products sold in this period.</p> :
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
