import Box from "@mui/material/Box";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { SweetenerSelect } from "@/components/sweetener-select";
import { BoxContents } from "@/components/box-contents";
import { layoutMedia } from "@/constants/layout";
import { formatMoney } from "@/lib/store-display";
import type { CartItem } from "@/models";
import type { Sweetener } from "@/models/product";
import type { CheckoutQuote } from "@/routes/delivery";

type CheckoutSummaryProps = {
  orderItems: CartItem[];
  quote?: CheckoutQuote;
  subtotal: number;
  unavailable: boolean;
  isProcessing: boolean;
  deliveryAmount: string;
  displayedTotal: string;
  onSweetenerChange: (item: CartItem, choice: Sweetener) => void;
};

const priceRow = { display: "flex", width: "100%", justifyContent: "space-between" } as const;

export function CheckoutSummary({
  orderItems, quote, subtotal, unavailable, isProcessing, deliveryAmount, displayedTotal, onSweetenerChange,
}: CheckoutSummaryProps) {
  const gstRows = quote?.serviceable ? [
    { label: "Integrated GST (IGST)", paise: quote.igstPaise },
    { label: "Central GST (CGST)", paise: quote.cgstPaise },
    { label: "State GST (SGST)", paise: quote.sgstPaise },
  ].filter(row => row.paise > 0) : [];

  return (
    <Box sx={{ minWidth: "0px", [layoutMedia.lg]: { gridColumnStart: "3", gridRowStart: "1" } }}>
      <Card className="lg:sticky lg:top-20">
        <CardHeader>
          <CardTitle className="text-lg sm:text-xl">Your Order</CardTitle>
        </CardHeader>
        <CardContent className="divide-y lg:max-h-[45vh] lg:overflow-y-auto">
          {orderItems.map((item, index) => (
            <Box key={item.id} sx={{
              "& > :not([hidden]) ~ :not([hidden])": {
                marginTop: "0.5rem",
                marginBottom: "0px",
              },
              py: "0.75rem",
              "&:first-child": { paddingTop: "0px" },
              "&:last-child": { paddingBottom: "0px" },
            }}>
              <Box sx={{
                display: "flex",
                flexDirection: "row",
                alignItems: "flex-start",
                justifyContent: "space-between",
                gap: "0.75rem",
                fontSize: "0.875rem",
                lineHeight: "1.25rem",
              }}>
                <Box sx={{ minWidth: "0px" }}>
                  <p className="break-words font-medium">{item.quantity} × {item.name}</p>
                  <BoxContents box={item.box} />
                </Box>
                <span className="shrink-0 tabular-nums">{formatMoney(quote ? quote.lineTotalsPaise[index] / 100 : item.price * item.quantity)}</span>
              </Box>
              {!item.box && <SweetenerSelect product={item} value={item.sweetener} unavailable={item.sweetenerUnavailable}
                disabled={isProcessing || item.packUnavailable} onChange={choice => onSweetenerChange(item, choice)} />}
            </Box>
          ))}
          {unavailable && <p role="alert" className="pt-3 text-sm text-destructive">Choose an available sweetener or remove the unavailable item from your cart.</p>}
          {orderItems.length === 0 && (
            <p className="text-muted-foreground text-center py-4">
              Your cart is empty.
            </p>
          )}
        </CardContent>
        <CardFooter className="flex-col items-start space-y-2 pt-4 border-t">
          <Box sx={priceRow}>
            <span>Subtotal</span>
            <span>₹{(quote?.subtotal ?? subtotal).toFixed(2)}</span>
          </Box>
          <Box sx={priceRow}>
            <span>Delivery</span>
            <span>{deliveryAmount}</span>
          </Box>
          {!!quote?.orderDiscount && <Box sx={priceRow}>
            <span>{quote.offerTitle || "Discount"}</span><span>−₹{quote.orderDiscount.toFixed(2)}</span>
          </Box>}
          {gstRows.map(({ label, paise }) => <Box key={label} sx={{ ...priceRow, gap: "0.5rem" }}><span>{label}</span><span>{formatMoney(paise / 100)}</span></Box>)}
          <Separator />
          <Box sx={{
            ...priceRow,
            fontSize: "1.125rem",
            lineHeight: "1.75rem",
            fontWeight: 700,
          }}>
            <span>Total</span>
            <span>{displayedTotal}</span>
          </Box>
        </CardFooter>
      </Card>
    </Box>
  );
}
