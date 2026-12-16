import Box from "@mui/material/Box";
import { layoutMedia } from "@/constants/layout";
import { useState } from "react";
import Image from "next/image";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import type { Product } from "@/models";
import { Button } from "@/components/ui/button-new";
import { Input } from "@/components/ui/input";
import { EmptyState, StatusBadge } from "@/components/store-feedback";
import { formatMoney } from "@/lib/store-display";
import { adminAction, adminSelect } from "./product-editor";

export function CatalogPanel({ products, busy, onAdd, onEdit, onDelete }: { products: Product[]; busy: string; onAdd: () => void; onEdit: (product: Product) => void; onDelete: (product: Product) => void }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [availability, setAvailability] = useState("all");
  const filtered = products.filter(product => (category === "all" || product.category === category) && (availability === "all" || (availability === "available") === (product.available !== false)) && `${product.name} ${product.description}`.toLowerCase().includes(query.trim().toLowerCase()));
  return <section aria-label="Manage products" className="space-y-4">
    <Box sx={{ display: "flex", flexWrap: "wrap", gap: "0.75rem" }}>
      <Box sx={{ position: "relative", minWidth: "0px", flex: "1 1 0%", flexBasis: "13rem" }}><Search className="absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" /><Input aria-label="Search products in catalog" type="search" placeholder="Search your catalog" className="h-11 pl-9" value={query} onChange={e => setQuery(e.target.value)} /></Box>
      <Button className={adminAction} onClick={onAdd} disabled={Boolean(busy)}><Plus />Add product</Button>
    </Box>
    <Box sx={{
      display: "grid",
      gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
      gap: "0.75rem",
      [layoutMedia.sm]: { maxWidth: "28rem" },
    }}><select aria-label="Filter product category" className={adminSelect} value={category} onChange={e => setCategory(e.target.value)}><option value="all">All categories</option><option value="laddu">Laddus</option><option value="pickle">Pickles</option><option value="gift">Gift boxes</option></select><select aria-label="Filter availability" className={adminSelect} value={availability} onChange={e => setAvailability(e.target.value)}><option value="all">All availability</option><option value="available">Available</option><option value="unavailable">Unavailable</option></select></Box>
    <p className="text-xs text-muted-foreground">{filtered.length} of {products.length} products</p>
    {filtered.length === 0 ? <EmptyState title={products.length ? "No matching products" : "Your catalog starts here"} description={products.length ? "Try a different search or filter." : "Add a product with an image, price and description to start selling."} /> : <Box sx={{ overflow: "hidden", borderRadius: "0.75rem", borderWidth: "1px", backgroundColor: "hsl(var(--card))" }}>
      {filtered.map(product => <article key={product.id} className="flex flex-wrap items-center gap-3 border-b p-4 last:border-b-0">
        <Image src={product.imageUrl || "/images/logo.png"} alt={product.name} width={64} height={64} className="h-16 w-16 shrink-0 rounded-lg border object-cover" />
        <Box sx={{ minWidth: "0px", flex: "1 1 0%" }}><h3 className="break-words text-sm font-semibold">{product.name}</h3><p className="mt-1 text-xs text-muted-foreground">{product.category === "laddu" ? "Laddus" : "Pickles"}{product.weight && ` · ${product.weight}`}</p><p className="mt-1 text-sm font-semibold text-orange-700 dark:text-orange-400">{formatMoney(product.price)}</p></Box>
        <Box sx={{
          display: "flex",
          width: "100%",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "0.5rem",
          borderTopWidth: "1px",
          paddingTop: "0.75rem",
          [layoutMedia.sm]: { width: "auto", justifyContent: "flex-end", borderTopWidth: "0px", paddingTop: "0px" },
        }}><StatusBadge status={product.available === false ? "unavailable" : "available"} /><Box sx={{ display: "flex", gap: "0.25rem" }}><Button variant="outline" className="h-11" disabled={Boolean(busy)} onClick={() => onEdit(product)} aria-label={`Edit ${product.name}`}><Pencil />Edit</Button><Button variant="ghost" className="h-11 w-11 text-destructive" disabled={Boolean(busy)} onClick={() => onDelete(product)} aria-label={`Delete ${product.name}`}><Trash2 /></Button></Box></Box>
      </article>)}
    </Box>}
  </section>;
}
