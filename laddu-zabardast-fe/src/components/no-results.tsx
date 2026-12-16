import Box from "@mui/material/Box";
import { SearchX } from "lucide-react";
import { Link } from "react-router-dom";


interface NoResultsProps {
  query: string | null;
}

export function NoResults({ query }: NoResultsProps) {
  return (
    <Box sx={{ marginLeft: "auto", marginRight: "auto", maxWidth: "36rem" }}>
      <Box sx={{
        marginTop: "2rem",
        borderRadius: "0.75rem",
        borderWidth: "2px",
        borderStyle: "dashed",
        borderColor: "hsl(var(--muted-foreground) / 0.2)",
        backgroundColor: "hsl(var(--background) / 0.5)",
        py: "3rem",
        textAlign: "center",
        "--tw-backdrop-blur": "blur(4px)",
        WebkitBackdropFilter: "var(--tw-backdrop-blur) var(--tw-backdrop-brightness) var(--tw-backdrop-contrast) var(--tw-backdrop-grayscale) var(--tw-backdrop-hue-rotate) var(--tw-backdrop-invert) var(--tw-backdrop-opacity) var(--tw-backdrop-saturate) var(--tw-backdrop-sepia)",
        backdropFilter: "var(--tw-backdrop-blur) var(--tw-backdrop-brightness) var(--tw-backdrop-contrast) var(--tw-backdrop-grayscale) var(--tw-backdrop-hue-rotate) var(--tw-backdrop-invert) var(--tw-backdrop-opacity) var(--tw-backdrop-saturate) var(--tw-backdrop-sepia)",
      }}>
        <Box sx={{ position: "relative", marginBottom: "1.5rem" }}>
          <SearchX className="h-16 w-16 mx-auto text-muted-foreground" />
          <Box sx={{
            position: "absolute",
            inset: "0px",
            animation: "pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite",
            opacity: 0.5,
            "--tw-blur": "blur(24px)",
            filter: "var(--tw-blur) var(--tw-brightness) var(--tw-contrast) var(--tw-grayscale) var(--tw-hue-rotate) var(--tw-invert) var(--tw-saturate) var(--tw-sepia) var(--tw-drop-shadow)",
          }}>
            <SearchX className="h-16 w-16 mx-auto text-primary" />
          </Box>
        </Box>
        <h3 className="text-xl font-semibold mb-4 text-foreground">
          No Results Found
        </h3>
        <p className="text-muted-foreground mb-8 px-6">
          {query
            ? `We couldn't find any products matching "${query}". Try adjusting your filters or search terms.`
            : "Start by entering a search term to find products."}
        </p>
        <Link to="/shop" className="inline-block">
          <button className="min-h-11 px-6 py-3 rounded-lg bg-orange-600 text-white font-medium transition-colors hover:bg-orange-700">
            Browse All Products
          </button>
        </Link>
      </Box>
    </Box>
  );
}
