import Box from "@mui/material/Box";
import { layoutMedia } from "@/constants/layout";
import type { Product } from "@/models";
import { ProductCard } from "@/components/product-card";
import { ArrowLeft, ArrowRight, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button-new";

interface Props { id?: string; title: string; products: Product[]; viewAllLink?: string; bgColor?: string; icon?: LucideIcon }
export function ProductStrip({ id, title, products, viewAllLink = "/shop", icon: Icon }: Props) {
  const heading = useId();
  const row = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  const check = useCallback(() => { const element = row.current;if (element) setEdges({ left: element.scrollLeft > 4, right: element.scrollLeft < element.scrollWidth - element.clientWidth - 4 }); }, []);
  useEffect(() => {
    const element = row.current;if (!element) return;check();
    const observer = new ResizeObserver(check);observer.observe(element);element.addEventListener("scroll", check, { passive: true });
    return () => { observer.disconnect();element.removeEventListener("scroll", check); };
  }, [check, products]);
  const scroll = (direction: -1 | 1) => row.current?.scrollBy({ left: row.current.clientWidth * 0.8 * direction, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  if (!products.length) return null;
  return <section id={id} aria-labelledby={heading} className="py-4 md:py-6">
    <Box sx={{
      mx: "auto",
      maxWidth: "80rem",
      px: "1rem",
      [layoutMedia.md]: { paddingLeft: "1.5rem", paddingRight: "1.5rem" },
    }}>
      <Box sx={{
        marginBottom: "0.75rem",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "0.75rem",
      }}><h2 id={heading} className="flex min-w-0 items-center gap-2 text-base font-bold tracking-tight sm:text-xl">{Icon && <Icon className="h-5 w-5 shrink-0 text-orange-700 dark:text-orange-400" aria-hidden="true" />}{title}</h2><Button asChild variant="ghost" className="h-11 shrink-0 px-2 text-xs font-semibold text-orange-700 dark:text-orange-400 sm:text-sm"><Link to={viewAllLink}>View all<ArrowRight /></Link></Button></Box>
      <Box ref={row} sx={{
        display: "flex",
        scrollSnapType: "x var(--tw-scroll-snap-strictness)",
        "--tw-scroll-snap-strictness": "proximity",
        gap: "0.75rem",
        overflowX: "auto",
        paddingBottom: "0.5rem",
        scrollbarWidth: "none",
        [layoutMedia.sm]: { gap: "1rem" },
        [layoutMedia.md]: { gap: "1.25rem" },
        "&::-webkit-scrollbar": { display: "none" },
      }} style={{ overscrollBehaviorX: "contain" }}>
        {products.map((product, index) => <Box key={product.id || product.key || index} sx={{
          width: "calc((100% - 12px) / 2)",
          minWidth: "0px",
          flexShrink: 0,
          scrollSnapAlign: "start",
          [layoutMedia.sm]: { width: "15rem" },
          [layoutMedia.md]: { width: "260px" },
        }}><ProductCard product={product} /></Box>)}
      </Box>
      {(edges.left || edges.right) && <Box sx={{
        marginTop: "0.5rem",
        display: "none",
        justifyContent: "flex-end",
        gap: "0.5rem",
        [layoutMedia.sm]: { display: "flex" },
      }}><Button variant="outline" size="icon" className="h-11 w-11 rounded-full" aria-label={`Scroll ${title} left`} disabled={!edges.left} onClick={() => scroll(-1)}><ArrowLeft /></Button><Button variant="outline" size="icon" className="h-11 w-11 rounded-full" aria-label={`Scroll ${title} right`} disabled={!edges.right} onClick={() => scroll(1)}><ArrowRight /></Button></Box>}
    </Box>
  </section>;
}
