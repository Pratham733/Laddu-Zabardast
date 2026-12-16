import Box from "@mui/material/Box";
import { ChevronDown } from "lucide-react";
import { LayoutSlot } from "@/components/ui/layout";
import { layoutMedia } from "@/constants/layout";
import type { SearchFilters } from "./search-results";

type FilterName = Exclude<keyof SearchFilters, "query">;
type SearchFilterProps = Pick<SearchFilters, FilterName> & {
  resultCount: number;
  onChange: (filter: FilterName, value: string) => void;
};

export function SearchFilterForm({ category, sort, minPrice, maxPrice, resultCount, onChange }: SearchFilterProps) {
  return (
    <details className="group rounded-xl border border-border bg-card p-4 sm:p-5 mb-6 filter-group">
      <summary className="flex min-h-6 cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
        <h2 className="text-lg font-semibold text-foreground">
          Refine Results
        </h2>
        <span className="flex items-center gap-2 text-xs text-muted-foreground">
          {resultCount} items<ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" />
        </span>
      </summary>
      <Box sx={{
        marginTop: "1rem",
        display: "grid",
        gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
        gap: "0.75rem",
        [layoutMedia.sm]: { gap: "1.5rem" },
        [layoutMedia.lg]: { gridTemplateColumns: "repeat(4, minmax(0, 1fr))" },
      }}>
        <LayoutSlot
          utilityClasses="group" sx={{
          display: "flex",
          flexDirection: "column",
          "& > :not([hidden]) ~ :not([hidden])": {
            marginTop: "0.5rem",
            marginBottom: "0px",
          },
        }}
          style={{
            transition: "transform 0.2s ease-out",
          }}
        >
          <label htmlFor="search-category" className="text-sm font-medium flex items-center gap-2">
            <span className="group-hover:text-primary transition-colors">
              Category
            </span>
          </label>
          <select
            id="search-category"
            className="w-full rounded-lg p-3 bg-background/50 border border-border/50 focus:border-primary/50 focus:ring-2 focus:ring-primary/20 transition-all hover:bg-background/70"
            onChange={(e) => onChange("category", e.target.value)}
            value={category}
            style={{
              transform: "translateZ(0)",
              backfaceVisibility: "hidden",
            }}
          >
            <option value="">All Categories</option>
            <option value="laddu">Laddu</option>
            <option value="pickle">Pickle</option>
          </select>
        </LayoutSlot>

        <Box sx={{
          display: "flex",
          flexDirection: "column",
          "& > :not([hidden]) ~ :not([hidden])": {
            marginTop: "0.5rem",
            marginBottom: "0px",
          },
        }}>
          <label htmlFor="search-sort" className="text-sm font-medium">Sort By</label>{" "}
          <select
            id="search-sort"
            className="w-full rounded-lg p-3 bg-background/50 border border-border/50 focus:border-primary/50 focus:ring-2 focus:ring-primary/20 transition-all"
            onChange={(e) => onChange("sort", e.target.value)}
            value={sort}
          >
            <option value="relevance">✨ Most Relevant</option>
            <option value="name-asc">↓ Name (A-Z)</option>
            <option value="name-desc">↑ Name (Z-A)</option>
            <option value="price-asc">↓ Price (Low to High)</option>
            <option value="price-desc">↑ Price (High to Low)</option>
          </select>
        </Box>

        <Box sx={{
          display: "flex",
          flexDirection: "column",
          "& > :not([hidden]) ~ :not([hidden])": {
            marginTop: "0.5rem",
            marginBottom: "0px",
          },
        }}>
          <label htmlFor="search-min-price" className="text-sm font-medium">Min Price</label>{" "}
          <Box sx={{ position: "relative" }}>
            <input
              id="search-min-price"
              type="number"
              className="w-full rounded-lg p-3 pl-7 bg-background/50 border border-border/50 focus:border-primary/50 focus:ring-2 focus:ring-primary/20 transition-all"
              value={minPrice}
              onChange={(e) => onChange("minPrice", e.target.value)}
              placeholder="Min Price"
              min="0"
            />
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
              ₹
            </span>
          </Box>
        </Box>

        <Box sx={{
          display: "flex",
          flexDirection: "column",
          "& > :not([hidden]) ~ :not([hidden])": {
            marginTop: "0.5rem",
            marginBottom: "0px",
          },
        }}>
          <label htmlFor="search-max-price" className="text-sm font-medium">Max Price</label>{" "}
          <Box sx={{ position: "relative" }}>
            <input
              id="search-max-price"
              type="number"
              className="w-full rounded-lg p-3 pl-7 bg-background/50 border border-border/50 focus:border-primary/50 focus:ring-2 focus:ring-primary/20 transition-all"
              value={maxPrice}
              onChange={(e) => onChange("maxPrice", e.target.value)}
              placeholder="Max Price"
              min="0"
            />
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
              ₹
            </span>
          </Box>
        </Box>
      </Box>
    </details>
  );
}
