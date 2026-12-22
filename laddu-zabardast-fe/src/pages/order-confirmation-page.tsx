import Box from "@mui/material/Box";
import { layoutMedia } from "@/constants/layout";
import { OrderInstructions } from "@/components/order-instructions";
import { CheckoutJourney } from "@/components/checkout-journey";
import Link from "next/link";
import { saveInvoice } from "@/mobile/invoice";
import { useSearchParams } from "next/navigation";
import { Button } from "@mui/material";
import { Check, Download, FileText } from "lucide-react";
import { useEffect, useState } from "react";
import { OrderSummary } from "@/components/order-summary";
import { motion } from "framer-motion";
import { Button as StorefrontButton } from "@/components/ui/button-new";
import { ConfettiFireworks } from "@/components/magicui/confetti";
import { generateInvoice } from "@/routes/orders";
import { getOrderDetails } from "@/queries";
import type { Order } from "@/models";


export default function OrderConfirmationPage() {
  const searchParams = useSearchParams();
  const orderId = searchParams?.get("orderId");

  const [order, setOrder] = useState<Order | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloadLoading, setDownloadLoading] = useState(false);
  const [invoiceError, setInvoiceError] = useState<string | null>(null);

  useEffect(() => {
    const fetchOrder = async () => {
      if (!orderId) {
        setError("Order ID not found in URL.");
        setIsLoading(false);
        console.error("Order ID not found in URL.");
        return;
      }

      setIsLoading(true);
      setError(null);
      setOrder(null);

      try {
        console.log(`Fetching order details for order ID: ${orderId}`);
        const orderData = await getOrderDetails(orderId);
        if (orderData) {
          console.log("Order details fetched successfully:", orderData);
          setOrder(orderData); // Ensure the backend response includes the totalAmount property
        } else {
          setError("Order not found.");
        }
      } catch (err) {
        console.error("Error fetching order details:", err);
        setError("Could not fetch order details.");
      } finally {
        setIsLoading(false);
      }
    };

    fetchOrder();
  }, [orderId]);

  const downloadInvoice = async () => {
    if (!order?.id) return;
    setInvoiceError(null);
    setDownloadLoading(true);
    try {
      const response = await generateInvoice(order.id);
      await saveInvoice(response, order.id);
    } catch (error) {
      const detail = error instanceof Error ? ` ${error.message}` : "";
      setInvoiceError(`Could not download the invoice.${detail}`);
    } finally {
      setDownloadLoading(false);
    }
  };

  if (isLoading) {
    return (
      <main className="container mx-auto px-4 py-8 md:px-6 md:py-12 flex flex-col items-center justify-center min-h-[70vh]">
        <Box component={motion.div}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.6 }}
        >
          <p className="text-lg font-medium animate-pulse">
            Loading confirmation...
          </p>
        </Box>
      </main>
    );
  }

  return (
    <main className="container mx-auto px-4 py-8 md:px-6 md:py-12 flex flex-col items-center justify-center min-h-[70vh]">
      {order && <CheckoutJourney step={4} />}
      {/* Confetti effect triggers on mount */}
      {order && <ConfettiFireworks />}
      <Box
        component={motion.div} sx={{
        width: "100%",
        maxWidth: "42rem",
        "& > :not([hidden]) ~ :not([hidden])": {
          "--tw-space-y-reverse": "0",
          marginTop: "calc(1.5rem * calc(1 - var(--tw-space-y-reverse)))",
          marginBottom: "calc(1.5rem * var(--tw-space-y-reverse))",
        },
        textAlign: "center",
      }}
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease: "easeOut" }}
      >
        <Box component={motion.div}
          initial={{ scale: 0.7, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{
            type: "spring",
            stiffness: 200,
            damping: 15,
            delay: 0.2,
          }}
        >
          <Check className="h-20 w-20 mx-auto text-green-500 drop-shadow-lg animate-bounce-in" />
        </Box>
        <motion.h1
          className="text-4xl md:text-5xl font-bold text-gradient mb-2"
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2, duration: 0.5 }}
        >
          {order ? "Order Confirmed!" : "Order confirmation unavailable"}
        </motion.h1>
        <motion.p
          className="text-lg text-muted-foreground mb-2"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.3, duration: 0.5 }}
        >
          {order && "Thank you for your purchase. Your order has been placed."}
        </motion.p>
        {error && <p className="text-red-500">{error}</p>}
        {order && (
          <Box
            component={motion.div} sx={{
              animation: "fade-in 0.5s ease-out forwards",
            "& > :not([hidden]) ~ :not([hidden])": {
              "--tw-space-y-reverse": "0",
              marginTop: "calc(1rem * calc(1 - var(--tw-space-y-reverse)))",
              marginBottom: "calc(1rem * var(--tw-space-y-reverse))",
            },
            borderRadius: "0.75rem",
            borderWidth: "1px",
            borderColor: "hsl(var(--border))",
            backgroundColor: "hsl(var(--muted) / 0.7)",
            padding: "1.5rem",
            textAlign: "left",
            "--tw-shadow": "0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)",
            "--tw-shadow-colored": "0 10px 15px -3px var(--tw-shadow-color), 0 4px 6px -4px var(--tw-shadow-color)",
            boxShadow: "var(--tw-ring-offset-shadow, 0 0 #0000), var(--tw-ring-shadow, 0 0 #0000), var(--tw-shadow)",
          }}
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4, duration: 0.5 }}
          >
            <Box sx={{
              marginBottom: "0.5rem",
              display: "flex",
              flexDirection: "column",
              gap: "0.5rem",
              [layoutMedia.md]: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
            }}>
              <Box>
                <span className="text-xs text-muted-foreground">Order ID:</span>
                <span className="ml-2 text-base font-semibold text-primary">
                  {order.id}
                </span>
              </Box>
            </Box>
            <Box sx={{ marginBottom: "0.5rem" }}>
              <span className="font-medium text-lg">Order Summary</span>
              <OrderSummary items={order.items} />
            </Box>
            <OrderInstructions instructions={order.instructions} />
            {order.deliveryFee !== undefined && <p className="text-sm text-muted-foreground">Delivery {order.deliveryFee ? `₹${order.deliveryFee.toFixed(2)}` : "free"}{order.deliveryMinDays ? ` · Estimated ${order.deliveryMinDays}–${order.deliveryMaxDays} days` : ""}</p>}
            {!!order.orderDiscount && <p className="text-sm text-muted-foreground">{order.offerTitle || "Offer discount"} −₹{order.orderDiscount.toFixed(2)}</p>}
            <Box sx={{
              marginTop: "1rem",
              display: "flex",
              flexDirection: "column",
              gap: "0.5rem",
              [layoutMedia.md]: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
            }}>
              {order.paymentMethod?.toLowerCase() === "cod" && (
                <p className="text-sm text-muted-foreground">Cash on delivery</p>
              )}
              <Box sx={{
                textAlign: "right",
                fontSize: "1.25rem",
                lineHeight: "1.75rem",
                fontWeight: 700,
                color: "hsl(var(--primary))",
              }}>
                Total: ₹{(order.totalAmount || 0).toFixed(2)}
              </Box>
            </Box>
          </Box>
        )}
        <Box
          component={motion.div} sx={{
          marginTop: "2rem",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          gap: "1rem",
          [layoutMedia.sm]: { flexDirection: "row" },
        }}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5, duration: 0.5 }}
        >
          <StorefrontButton asChild className="rounded-full bg-orange-600 px-6 text-white">
            <Link href="/">Continue Shopping</Link>
          </StorefrontButton>
          {order?.id && (
            <Button
              type="button"
              variant="outlined"
              startIcon={<Download className="h-4 w-4" />}
              disabled={downloadLoading}
              onClick={downloadInvoice}
            >
              {downloadLoading ? "Preparing invoice…" : "Download invoice"}
            </Button>
          )}
          <StorefrontButton asChild variant="outline" className="rounded-full px-6">
            <Link href="/orders"><FileText className="h-4 w-4" /> View Orders</Link>
          </StorefrontButton>
        </Box>
        {invoiceError && <p role="alert" className="text-sm text-destructive">{invoiceError}</p>}
      </Box>
    </main>
  );
}
