import Box from "@mui/material/Box";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { NoResults } from "@/components/no-results";
import { ProductCard } from "@/components/product-card";
import { SearchFilterForm } from "@/components/search/search-filters";
import { findSearchResults } from "@/components/search/search-results";
import { layoutMedia, storefrontContainer } from "@/constants/layout";
import type { Product } from "@/models";
import { getProducts } from "@/routes/products";

export default function SearchPage() {
  const [params, setParams] = useSearchParams();
  const query = params.get("q") || null;
  const category = params.get("category") || "";
  const sort = params.get("sort") || "relevance";
  const minPrice = params.get("minPrice") || "";
  const maxPrice = params.get("maxPrice") || "";
  const [products, setProducts] = useState<Product[]>();
  const isLoading = products === undefined;
  const results = useMemo(
    () => findSearchResults(products ?? [], { query, category, sort, minPrice, maxPrice }),
    [products, query, category, sort, minPrice, maxPrice],
  );

  useEffect(() => {
    let active = true;
    getProducts()
      .then(data => {
        if (active) setProducts((data.products ?? []).filter(p => p?.name && p.price && p.category && p.id));
      })
      .catch(error => {
        if (active) {
          console.error("Failed to fetch products:", error);
          setProducts([]);
        }
      });
    return () => { active = false; };
  }, []);

  function changeFilter(filter: "category" | "sort" | "minPrice" | "maxPrice", value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(filter, value);
    else next.delete(filter);
    setParams(next, { replace: filter === "minPrice" || filter === "maxPrice" });
  }

  return (
    <Box sx={[storefrontContainer, {
      [layoutMedia.md]: {
        px: "1.5rem",
        py: "3rem",
      },
      px: "1rem",
      py: "2rem",
    }]}>
      <Box sx={{
        mx: "auto",
        marginBottom: "1.5rem",
        maxWidth: "42rem",
        textAlign: "center",
        [layoutMedia.md]: { marginBottom: "3rem" },
      }}>
        <h1 className="text-2xl md:text-4xl font-bold mb-3 text-foreground">
          Search Results {query ? <span className="font-normal">for</span> : ""}
        </h1>
        {query && (
          <p className="text-lg md:text-2xl font-light text-muted-foreground break-words">
            "{query}"
          </p>
        )}
      </Box>{" "}
      <SearchFilterForm category={category} sort={sort} minPrice={minPrice} maxPrice={maxPrice}
        resultCount={results.length} onChange={changeFilter} />
      {isLoading ? (
        <Box sx={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          "& > :not([hidden]) ~ :not([hidden])": {
            marginTop: "1rem",
            marginBottom: "0px",
          },
          py: "4rem",
        }}>
          <Box sx={{ position: "relative" }}>
            <Loader2 className="h-12 w-12 animate-spin text-primary" />
            <Box sx={{
              position: "absolute",
              inset: "0px",
              height: "3rem",
              width: "3rem",
              animation: "ping 1s cubic-bezier(0, 0, 0.2, 1) infinite",
              borderRadius: "9999px",
              backgroundColor: "hsl(var(--primary))",
              opacity: 0.2,
            }} />
          </Box>
          <p className="text-base font-medium text-primary animate-pulse">
            Finding the perfect products for you...
          </p>
        </Box>
      ) : results.length > 0 ? (
        <Box sx={{
          display: "grid",
          gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
          gap: "0.75rem",
          [layoutMedia.md]: { gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "1.5rem" },
          [layoutMedia.xl]: { gridTemplateColumns: "repeat(4, minmax(0, 1fr))" },
        }}>
          {results.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </Box>
      ) : (
        <NoResults query={query} />
      )}
    </Box>
  );
}
