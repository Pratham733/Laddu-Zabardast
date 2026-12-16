// src/app/order-confirmation/OrderSummary.tsx

import Box from "@mui/material/Box";
import { LayoutSlot } from "@/components/ui/layout";
import Image from "next/image";
import { Package } from "lucide-react";
import { sweetenerLabel } from "@/lib/sweeteners";
import { BoxContents } from "@/components/box-contents";
import type { OrderItem } from "@/models";

export function OrderSummary({ items }: { items: OrderItem[] }) {
  return (
    <Box sx={{
      "& > :not([hidden]) ~ :not([hidden])": {
        "--tw-divide-y-reverse": "0",
        borderTopWidth: "calc(1px * calc(1 - var(--tw-divide-y-reverse)))",
        borderBottomWidth: "calc(1px * var(--tw-divide-y-reverse))",
        borderColor: "hsl(var(--border))",
      },
      overflow: "hidden",
      borderRadius: "var(--radius)",
      backgroundColor: "hsl(var(--background) / 0.8)",
      "--tw-shadow": "0 1px 2px 0 rgb(0 0 0 / 0.05)",
      "--tw-shadow-colored": "0 1px 2px 0 var(--tw-shadow-color)",
      boxShadow: "var(--tw-ring-offset-shadow, 0 0 #0000), var(--tw-ring-shadow, 0 0 #0000), var(--tw-shadow)",
      "--tw-backdrop-blur": "blur(12px)",
      WebkitBackdropFilter: "var(--tw-backdrop-blur) var(--tw-backdrop-brightness) var(--tw-backdrop-contrast) var(--tw-backdrop-grayscale) var(--tw-backdrop-hue-rotate) var(--tw-backdrop-invert) var(--tw-backdrop-opacity) var(--tw-backdrop-saturate) var(--tw-backdrop-sepia)",
      backdropFilter: "var(--tw-backdrop-blur) var(--tw-backdrop-brightness) var(--tw-backdrop-contrast) var(--tw-backdrop-grayscale) var(--tw-backdrop-hue-rotate) var(--tw-backdrop-invert) var(--tw-backdrop-opacity) var(--tw-backdrop-saturate) var(--tw-backdrop-sepia)",
    }}>
      {items.map((item, idx) => (
        <LayoutSlot
          key={item.id || idx}
          utilityClasses="animate-fade-in" sx={{ display: "flex", alignItems: "center", gap: "1rem", padding: "1rem" }}
        >
          <Box sx={{
            height: "5rem",
            width: "5rem",
            flexShrink: 0,
            overflow: "hidden",
            borderRadius: "var(--radius)",
            borderWidth: "1px",
            backgroundColor: "hsl(var(--muted))",
          }}>
            {item.box ? (
              <Box sx={{ display: "grid", height: "100%", placeItems: "center" }}>
                <Package aria-hidden="true" className="h-7 w-7 text-primary" />
              </Box>
            ) : (
              <Image
                src={item.imageUrl || "/images/logo.png"}
                alt={item.name}
                width={80}
                height={80}
                className="object-cover w-full h-full"
              />
            )}
          </Box>
          <Box sx={{ minWidth: "0px", flex: "1 1 0%" }}>
            <Box sx={{
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              fontSize: "1rem",
              lineHeight: "1.5rem",
              fontWeight: 600,
            }}>{item.name}</Box>
            {item.sweetener && <p className="text-sm text-muted-foreground">{sweetenerLabel(item.sweetener)}</p>}<BoxContents box={item.box} />
            <Box sx={{ fontSize: "0.875rem", lineHeight: "1.25rem", color: "hsl(var(--muted-foreground))" }}>
              Qty: {item.quantity}
            </Box>
            <Box sx={{ fontSize: "0.875rem", lineHeight: "1.25rem", color: "hsl(var(--muted-foreground))" }}>
              Unit: ₹{item.price.toFixed(2)}
            </Box>
          </Box>
          <Box sx={{
            minWidth: "80px",
            textAlign: "right",
            fontSize: "1.125rem",
            lineHeight: "1.75rem",
            fontWeight: 700,
            color: "hsl(var(--primary))",
          }}>
            ₹{(item.price * item.quantity).toFixed(2)}
          </Box>
        </LayoutSlot>
      ))}
    </Box>
  );
}
