// src/app/wishlist/page.tsx

import Box from "@mui/material/Box";
import { layoutMedia, storefrontContainer } from "@/constants/layout";
import React from "react";
import { useWishlist } from "@/hooks";
import { ProductCard } from "@/components/product-card";
import { motion } from "framer-motion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@mui/material";
import { Link } from "react-router-dom";
import { HeartOff } from "lucide-react"; // icon for empty wishlist


const containerVariants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1,
    },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: "easeOut" } },
};

const WishlistPage: React.FC = () => {
  const { wishlist, isInitialised } = useWishlist();

  // Defensive: filter out undefined/null products
  const validWishlist = Array.isArray(wishlist)
    ? wishlist.filter((p) => p && p.id)
    : [];

  if (!isInitialised) {
    return (
      <Box sx={[storefrontContainer, {
        [layoutMedia.md]: {
          px: "1.5rem",
          py: "3rem",
        },
        display: "flex",
        minHeight: "40vh",
        alignItems: "center",
        justifyContent: "center",
        px: "1rem",
        py: "2rem",
      }]}>
        <span className="text-lg text-muted-foreground animate-pulse">
          Loading your wishlist...
        </span>
      </Box>
    );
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
      <motion.h1
        className="text-3xl md:text-4xl font-bold text-center mb-8 md:mb-12 text-gradient"
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
      >
        My Wishlist
      </motion.h1>

      {validWishlist.length === 0 ? (
        <Box component={motion.div}
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5 }}
        >
          <Card className="text-center py-12 mt-8 shadow-sm border-dashed border-muted-foreground/50">
            <CardHeader>
              <HeartOff className="h-16 w-16 mx-auto text-muted-foreground mb-4" />
              <CardTitle className="text-2xl font-semibold">
                Your Wishlist is Empty
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground mb-6">
                Looks like you haven't added any favorites yet. Explore our
                products and save what you love!
              </p>
              <Link to="/shop">
                <Button variant="contained">Discover Products</Button>
              </Link>
            </CardContent>
          </Card>
        </Box>
      ) : (
        <Box sx={{ display: "flex", width: "100%", flexDirection: "column" }}>
          <Box sx={{
            marginBottom: "1rem",
            display: "flex",
            flexDirection: "column",
            gap: "0.5rem",
            [layoutMedia.md]: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
          }}>
            <span className="font-semibold text-lg">
              {validWishlist.length} Saved Product
              {validWishlist.length > 1 ? "s" : ""}
            </span>
            <Link to="/shop">
              <Button variant="outlined">Continue Shopping</Button>
            </Link>
          </Box>
          <Box sx={{
            display: "grid",
            gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
            gap: "0.75rem",
            [layoutMedia.md]: { gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "1.5rem" },
            [layoutMedia.xl]: { gridTemplateColumns: "repeat(4, minmax(0, 1fr))" },
          }}>
            {validWishlist.map((product) => (
              <Box
                key={product.id}
                variants={itemVariants}
                initial="hidden"
                animate="show"
                exit="hidden"
                whileHover={{
                  scale: 1.03,
                  boxShadow: "0 4px 24px rgba(0,0,0,0.10)",
                }}
                component={motion.div} sx={{
                transitionProperty: "all",
                transitionTimingFunction: "cubic-bezier(0.4, 0, 0.2, 1)",
                transitionDuration: "150ms",
              }}
              >
                <ProductCard product={product} />
              </Box>
            ))}
          </Box>
        </Box>
      )}
    </Box>
  );
};

export default WishlistPage;
