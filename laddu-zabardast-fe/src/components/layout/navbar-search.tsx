import { Box, CircularProgress, Typography } from "@mui/material";
import { Search, X } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useRef, useState } from "react";
import { searchProducts } from "@/queries";
import type { Product } from "@/types";

const searchBorderColor = "rgba(255, 255, 255, 0.72)";

export function NavbarSearch({ onSearch }: { onSearch: (query: string) => void }) {
  const [searchQuery, setSearchQuery] = useState("");
  const [suggestions, setSuggestions] = useState<Product[]>([]);
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const isDark = useTheme().resolvedTheme === "dark";

  // Handle outside click to close suggestions dropdown
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setIsPopoverOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Function to handle search submission (navigating to search page)
  const handleSearchSubmit = (query: string) => {
    setIsPopoverOpen(false);
    setSearchQuery("");
    if (query.trim()) onSearch(query.trim());
  };

  useEffect(() => {
    const query = searchQuery.trim();
    setSuggestions([]);
    setIsSearching(Boolean(query));
    if (!query) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const { products } = await searchProducts(query);
        if (active) setSuggestions(products ?? []);
      } catch {
        if (active) setSuggestions([]);
      } finally {
        if (active) setIsSearching(false);
      }
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [searchQuery]);

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(event.target.value);
    setIsPopoverOpen(true);
  };

  // Clear timeouts on unmount & add Cmd+K keyboard shortcut
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
        setIsPopoverOpen((prev) => !prev);
      }
      if (e.key === "Escape") {
        setIsPopoverOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  return (
    <Box
      ref={searchContainerRef}
      sx={{
        display: { xs: "none", sm: "block" },
        flex: 1,
        minWidth: 0,
        maxWidth: 580,
        overflow: "visible",
        position: "relative",
        zIndex: 50,
      }}
    >
      <Box
        component="form"
        onSubmit={(e: React.FormEvent) => {
          e.preventDefault();
          handleSearchSubmit(searchQuery);
        }}
        sx={{
          position: "relative",
          width: "100%",
          display: "flex",
          alignItems: "center",
          backgroundColor: "#ea580c",
          border: `2px solid ${searchBorderColor}`,
          borderRadius: isPopoverOpen ? "8px 8px 0 0" : "8px",
          borderBottomColor: isPopoverOpen
            ? "transparent"
            : searchBorderColor,

          transition:
            "border-radius 0.15s ease, border-color 0.15s ease",
          height: 44,
          px: "14px",
        }}
      >
        <Box
          component="button"
          type="submit"
          aria-label="Search"
          sx={{
            p: "4px",
            ml: "-4px",
            mr: "8px",
            color: "rgba(255,255,255,0.8)",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            borderRadius: "50%",
            flexShrink: 0,
            background: "none",
            border: "none",
            transition: "all 0.15s ease",
            "&:hover": {
              color: "#fff",
              backgroundColor: "rgba(255,255,255,0.1)",
            },
          }}
        >
          <Search size={16} color="white" />
        </Box>

        <Box
          component="input"
          ref={searchInputRef}
          type="text"
          name="search"
          placeholder="Search products, laddus, pickles..."
          value={searchQuery}
          onChange={handleInputChange}
          onFocus={() => setIsPopoverOpen(true)}
          autoComplete="off"
          sx={{
            flex: 1,
            backgroundColor: "transparent",
            color: "#fff",
            fontSize: "0.875rem",
            fontWeight: 500,
            outline: "none",
            border: "none",
            height: "100%",
            minWidth: 0,
            "&::placeholder": {
              color: "rgba(255,255,255,0.75)",
            },
          }}
        />

        {searchQuery && (
          <Box
            component="button"
            type="button"
            onClick={() => {
              setSearchQuery("");
              setSuggestions([]);
              searchInputRef.current?.focus();
            }}
            aria-label="Clear search"
            sx={{
              p: "4px",
              borderRadius: "50%",
              color: "rgba(255,255,255,0.7)",
              cursor: "pointer",
              flexShrink: 0,
              background: "none",
              border: "none",
              display: "flex",
              alignItems: "center",
              transition: "all 0.15s ease",
              "&:hover": {
                color: "#fff",
                backgroundColor: "rgba(255,255,255,0.15)",
              },
            }}
          >
            <X size={16} />
          </Box>
        )}
      </Box>

      {/* Dropdown for options connected with curve directly from the search bar */}
      {isPopoverOpen && searchQuery.trim() && (
        <Box
          sx={{
            position: "absolute",
            top: "100%",
            left: 0,
            right: 0,
            backgroundColor: "#ea580c",
            borderLeft: `2px solid ${searchBorderColor}`,
            borderRight: `2px solid ${searchBorderColor}`,
            borderBottom: `2px solid ${searchBorderColor}`,
            borderTop: `1px solid ${isDark ? "rgba(0,0,0,0.15)" : "rgba(255,255,255,0.25)"}`,
            borderRadius: "0 0 8px 8px",
            boxShadow: "0 20px 35px -5px rgba(0,0,0,0.35)",
            overflow: "hidden",
            zIndex: 60,
          }}
        >
          {/* Loading state */}
          {isSearching ? (
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 1,
                py: 2.5,
              }}
            >
              <CircularProgress size={18} sx={{ color: "white" }} />
              <Typography
                sx={{
                  fontSize: "0.875rem",
                  fontWeight: 500,
                  color: "#fff",
                }}
              >
                Searching delicacies...
              </Typography>
            </Box>
          ) : (
            /* Matched suggestions */
            suggestions.length > 0 ? (
              <Box
                sx={{
                  maxHeight: 288,
                  overflowY: "auto",
                  py: 0.5,
                  "&::-webkit-scrollbar": { display: "none" },
                }}
              >
                {suggestions.map((product) => (
                  <Box
                    component="button"
                    key={product.id || product.key}
                    type="button"
                    onClick={() =>
                      handleSearchSubmit(product.name)
                    }
                    onMouseDown={(e: React.MouseEvent) =>
                      e.preventDefault()
                    }
                    sx={{
                      width: "100%",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 1.5,
                      px: 2,
                      py: 1.25,
                      fontSize: "0.875rem",
                      textAlign: "left",
                      color: "#fff",
                      cursor: "pointer",
                      background: "none",
                      border: "none",
                      borderBottom:
                        "1px solid rgba(255,255,255,0.15)",
                      transition: "background 0.15s ease",
                      "&:last-of-type": { borderBottom: "none" },
                      "&:hover": {
                        backgroundColor: "rgba(255,255,255,0.15)",
                      },
                      "&:active": {
                        backgroundColor: "rgba(255,255,255,0.2)",
                      },
                    }}
                  >
                    <Box
                      sx={{
                        display: "flex",
                        alignItems: "center",
                        gap: 1,
                        minWidth: 0,
                      }}
                    >
                      <Search
                        size={14}
                        style={{
                          color: "rgba(255,255,255,0.75)",
                          flexShrink: 0,
                        }}
                      />
                      <Typography
                        sx={{
                          fontWeight: 500,
                          color: "#fff",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                          fontSize: "0.875rem",
                        }}
                      >
                        {product.name}
                      </Typography>
                    </Box>
                    <Box
                      sx={{
                        display: "flex",
                        alignItems: "center",
                        gap: 1,
                        flexShrink: 0,
                      }}
                    >
                      {product.price && (
                        <Typography
                          sx={{
                            fontSize: "0.75rem",
                            fontWeight: 700,
                            color: "rgba(255,255,255,0.9)",
                          }}
                        >
                          ₹{product.price}
                        </Typography>
                      )}
                      {product.category && (
                        <Box
                          component="span"
                          sx={{
                            fontSize: "0.6875rem",
                            fontWeight: 600,
                            px: 1,
                            py: 0.25,
                            borderRadius: "9999px",
                            backgroundColor:
                              "rgba(255,255,255,0.2)",
                            color: "#fff",
                            textTransform: "capitalize",
                          }}
                        >
                          {product.category}
                        </Box>
                      )}
                    </Box>
                  </Box>
                ))}
                <Box
                  sx={{
                    p: 1,
                    borderTop: "1px solid rgba(255,255,255,0.15)",
                    backgroundColor: "rgba(0,0,0,0.1)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    px: 2,
                  }}
                >
                  <Typography
                    sx={{
                      fontSize: "0.75rem",
                      color: "rgba(255,255,255,0.8)",
                    }}
                  >
                    Press Enter to view all results
                  </Typography>
                  <Box
                    component="button"
                    type="button"
                    onClick={() => handleSearchSubmit(searchQuery)}
                    sx={{
                      color: "#fff",
                      textDecoration: "underline",
                      fontSize: "0.75rem",
                      fontWeight: 500,
                      background: "none",
                      border: "none",
                      cursor: "pointer",
                      "&:hover": {
                        color: "rgba(255,255,255,0.9)",
                      },
                    }}
                  >
                    View all &rarr;
                  </Box>
                </Box>
              </Box>
            ) : (
              /* No products found */
              <Box sx={{ py: 2, px: 2, textAlign: "center" }}>
                <Typography
                  sx={{
                    fontSize: "0.875rem",
                    color: "rgba(255,255,255,0.9)",
                    fontWeight: 500,
                  }}
                >
                  No products found for &ldquo;{searchQuery}&rdquo;
                </Typography>
                <Box
                  component="button"
                  type="button"
                  onClick={() => handleSearchSubmit(searchQuery)}
                  sx={{
                    mt: 1,
                    fontSize: "0.75rem",
                    fontWeight: 600,
                    px: 1.5,
                    py: 0.5,
                    borderRadius: "9999px",
                    backgroundColor: "rgba(255,255,255,0.2)",
                    color: "#fff",
                    border: "none",
                    cursor: "pointer",
                    transition: "background 0.15s ease",
                    "&:hover": {
                      backgroundColor: "rgba(255,255,255,0.3)",
                    },
                  }}
                >
                  Search for &ldquo;{searchQuery}&rdquo; anyway
                  &rarr;
                </Box>
              </Box>
            )
          )}
        </Box>
      )}
    </Box>
  );
}
