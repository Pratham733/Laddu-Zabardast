import type { Product } from "@/models";

export interface SearchFilters {
  query: string | null;
  category: string;
  sort: string;
  minPrice: string;
  maxPrice: string;
}

const sortProducts: Record<string, (a: Product, b: Product) => number> = {
  "name-asc": (a, b) => a.name.localeCompare(b.name),
  "name-desc": (a, b) => b.name.localeCompare(a.name),
  "price-asc": (a, b) => a.price - b.price,
  "price-desc": (a, b) => b.price - a.price,
};

export function findSearchResults(products: Product[], filters: SearchFilters) {
  const query = filters.query?.toLowerCase();
  if (!query) return [];
  const min = filters.minPrice ? Number(filters.minPrice) : 0;
  const max = filters.maxPrice ? Number(filters.maxPrice) : Infinity;
  const matches = products.filter(product =>
    product.available !== false &&
    (!filters.category || product.category === filters.category) &&
    product.price >= min &&
    product.price <= max &&
    (product.name.toLowerCase().includes(query) ||
      product.description?.toLowerCase().includes(query) ||
      product.category.toLowerCase().includes(query)),
  );
  if (Object.hasOwn(sortProducts, filters.sort)) matches.sort(sortProducts[filters.sort]);
  return matches;
}
