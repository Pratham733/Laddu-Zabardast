import Box from "@mui/material/Box";
import { layoutMedia } from "@/constants/layout";
import type { Product } from "@/types";
import { ProductCard } from "@/components/product-card";
import { motion } from "framer-motion";
import { useState, useMemo } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@mui/material";

interface ProductShowcaseProps {
  id?: string;
  title: string;
  products: Product[];
}

const containerVariants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1,
      delayChildren: 0.2,
    },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: "easeOut" } },
};

export function ProductShowcase({ id, title, products }: ProductShowcaseProps) {
  const [filteredCategory, setFilteredCategory] = useState<string | null>(null);
  const [sortOption, setSortOption] = useState("name-asc");

  // Memoize category list
  const allCategories = useMemo(
    () => Array.from(new Set(products.map((p: Product) => p.category))),
    [products],
  );

  // Memoize filtered products
  const filteredProducts = useMemo(
    () =>
      products.filter(
        (product: Product) =>
          !filteredCategory || product.category === filteredCategory,
      ),
    [products, filteredCategory],
  );

  // Memoize sorted products
  const sortedProducts = useMemo(() => {
    return [...filteredProducts].sort((a: Product, b: Product) => {
      if (sortOption === "name-asc") return a.name.localeCompare(b.name);
      if (sortOption === "name-desc") return b.name.localeCompare(a.name);
      if (sortOption === "price-asc") return a.price - b.price;
      if (sortOption === "price-desc") return b.price - a.price;
      return 0;
    });
  }, [filteredProducts, sortOption]);

  const handleCategoryChange = (category: string | null) => {
    setFilteredCategory(category);
  };

  const handleSortChange = (sort: string) => {
    setSortOption(sort);
  };

  return (
    <section id={id} className="py-12 md:py-16 lg:py-20 overflow-hidden">
      <Box sx={{
        width: "100%",
        [layoutMedia.sm]: { maxWidth: "640px" },
        [layoutMedia.md]: { maxWidth: "768px", paddingLeft: "1.5rem", paddingRight: "1.5rem" },
        [layoutMedia.lg]: { maxWidth: "1024px" },
        [layoutMedia.xl]: { maxWidth: "1280px" },
        [layoutMedia.xxl]: { maxWidth: "1536px" },
        px: "1rem",
      }}>
        <motion.h2
          className="text-3xl md:text-4xl font-bold text-center mb-8 md:mb-12 text-gradient"
          initial={{ opacity: 0, y: -20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.5 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
        >
          {title}
        </motion.h2>

        {/* Filter and Sort Controls */}
        <Box
          component={motion.div} sx={{
          marginBottom: "2.5rem",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "1rem",
          [layoutMedia.sm]: { flexDirection: "row" },
        }}
          initial={{ opacity: 0, y: -10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.5 }}
          transition={{ duration: 0.5, delay: 0.1, ease: "easeOut" }}
        >
          <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: "0.5rem" }}>
            {allCategories.map((category) => (
              <Button
                key={category}
                variant={
                  filteredCategory === category ? "contained" : "outlined"
                }
                size="small"
                onClick={() =>
                  handleCategoryChange(
                    category === filteredCategory ? null : category,
                  )
                }
                className="capitalize transition-all"
              >
                {category}
              </Button>
            ))}

            <Select onValueChange={handleSortChange} defaultValue={sortOption}>
              <SelectTrigger className="select-trigger w-full">
                <SelectValue placeholder="Sort by..." />
              </SelectTrigger>
              <SelectContent className="text-sm">
                <SelectItem value="name-asc">Name (A-Z)</SelectItem>
                <SelectItem value="name-desc">Name (Z-A)</SelectItem>
                <SelectItem value="price-asc">Price (Low to High)</SelectItem>
                <SelectItem value="price-desc">Price (High to Low)</SelectItem>
              </SelectContent>
            </Select>
          </Box>
        </Box>

        {/* Product Grid */}
        <Box
          component={motion.div} sx={{
          display: "grid",
          gridTemplateColumns: "repeat(1, minmax(0, 1fr))",
          gap: "1.5rem",
          [layoutMedia.sm]: { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" },
          [layoutMedia.md]: { gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "2rem" },
          [layoutMedia.lg]: { gridTemplateColumns: "repeat(4, minmax(0, 1fr))" },
        }}
          variants={containerVariants}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, amount: 0.1 }}
        >
          {sortedProducts.length > 0 ? (
            sortedProducts.map((product) => (
              <Box component={motion.div}
                key={product.id || product.key || product.id}
                variants={itemVariants}
              >
                <ProductCard product={product} />
              </Box>
            ))
          ) : (
            <p className="text-center text-muted-foreground col-span-full">
              No products found for this category.
            </p>
          )}
        </Box>
      </Box>
    </section>
  );
}
