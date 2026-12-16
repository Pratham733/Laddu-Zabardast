import Box from "@mui/material/Box";
import { LayoutSlot } from "@/components/ui/layout";
import { layoutMedia, storefrontContainer } from "@/constants/layout";
import { OrderInstructions } from "@/components/order-instructions";
import { OrderHistoryActions } from "@/components/order-history-actions";
import { sweetenerLabel } from "@/lib/sweeteners";
import { BoxContents } from "@/components/box-contents";
import { Link } from "react-router-dom";
import { EmptyState, ErrorState, LoadingState } from "@/components/store-feedback";
import Image from "next/image";
import { useEffect, useState, useMemo } from "react";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@mui/material";
import { format, parseISO, compareDesc } from "date-fns";
import type { Order, SimplifiedOrder } from "@/models";
import { useAuth } from "@/hooks";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
  TooltipProvider,
} from "@/components/ui/tooltip";
import {
  CheckCircle,
  Truck,
  Package,
  XCircle,
  LoaderCircle,
  ChevronDown,
} from "lucide-react";
import {
  getUserOrders,
  getOrderDetails,
  groupOrdersByMonth,
} from "@/queries/order";

// Helper for status badge color
const statusBadge = (status: string) => {
  switch (status.toLowerCase()) {
    case "pending":
      return <Badge variant="outline">Pending</Badge>;
    case "processing":
      return (
        <Badge
          variant="secondary"
          className="bg-yellow-100 text-yellow-800 border-yellow-300"
        >
          Processing
        </Badge>
      );
    case "shipped":
      return (
        <Badge
          variant="secondary"
          className="bg-blue-100 text-blue-800 border-blue-300"
        >
          Shipped
        </Badge>
      );
    case "delivered":
      return (
        <Badge
          variant="secondary"
          className="bg-green-100 text-green-800 border-green-300"
        >
          Delivered
        </Badge>
      );
    case "cancelled":
      return (
        <Badge
          variant="destructive"
          className="bg-red-100 text-red-800 border-red-300"
        >
          Cancelled
        </Badge>
      );
    default:
      return <Badge variant="outline">{status}</Badge>;
  }
};

// Helper for progress bar value
const statusProgress = (status: string) => {
  switch (status.toLowerCase()) {
    case "processing":
      return 25;
    case "shipped":
      return 60;
    case "delivered":
      return 100;
    case "cancelled":
      return 0;
    default:
      return 0;
  }
};

// Helper for status icon
const statusIcon = (status: string) => {
  switch (status.toLowerCase()) {
    case "processing":
      return (
        <LoaderCircle className="text-yellow-500 animate-spin" size={18} />
      );
    case "shipped":
      return <Truck className="text-blue-500" size={18} />;
    case "delivered":
      return <CheckCircle className="text-green-500" size={18} />;
    case "cancelled":
      return <XCircle className="text-red-500" size={18} />;
    default:
      return <Package className="text-gray-400" size={18} />;
  }
};

export default function OrdersPage() {
  const { token, user } = useAuth();
  const [orders, setOrders] = useState<SimplifiedOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [detailErrors, setDetailErrors] = useState<Record<string, string>>({});
  const [details, setDetails] = useState<Record<string, Order | null>>({});
  const [loadingDetails, setLoadingDetails] = useState<Record<string, boolean>>(
    {},
  );

  useEffect(() => {
    if (!user?.email) {
      // Keep this log for debugging auth issues
      console.error("Email missing. Please log in.");
      setLoading(false);
      setError("Please log in to view your orders.");
      return;
    }

    setError(null);
    setLoading(true);

    getUserOrders(user.email)
      .then((data) => {
        setOrders(data);
      })
      .catch((err) => {
        // Keep this log for debugging API errors
        console.error("Error fetching orders:", err);
        setError("Failed to load orders. Please try again later.");
      })
      .finally(() => setLoading(false));
  }, [user?.email, token, attempt]);

  async function handleViewDetails(orderId: string) {
    if (!user) {
      // Keep this log for debugging auth issues
      console.error("No user available. Please log in.");
      setError("Please log in to view order details.");
      return;
    }

    if (details[orderId]) {
      setDetails((prev) => ({ ...prev, [orderId]: null }));
      return;
    }

    setLoadingDetails((prev) => ({ ...prev, [orderId]: true }));
    setDetailErrors(current => ({ ...current, [orderId]: "" }));
    try {
      const fullOrder = await getOrderDetails(orderId);
      setDetails((prev) => ({ ...prev, [orderId]: fullOrder || null }));
    } catch (err) {
      // Keep this log for debugging API errors
      console.error(`Error fetching order details for ${orderId}:`, err);
      setDetailErrors(current => ({ ...current, [orderId]: "Failed to load this order's details. Please try again." }));
    } finally {
      setLoadingDetails((prev) => ({ ...prev, [orderId]: false }));
    }
  }

  const groupedOrders = useMemo(() => groupOrdersByMonth(orders), [orders]);

  if (loading) return <LoadingState label="Loading your orders…" />;

  if (error)
    return (
      <Box sx={[storefrontContainer, {
        px: "1rem",
        py: "2rem",
      }]}><ErrorState message={error} onRetry={() => setAttempt(value => value + 1)} /></Box>
    );

  const totalOrders = orders.length;

  return (
    <Box sx={[storefrontContainer, {
      [layoutMedia.md]: { paddingLeft: "1rem", paddingRight: "1rem", paddingTop: "2rem", paddingBottom: "2rem" },
      px: "0.5rem",
      py: "1.5rem",
    }]}>
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3"><Box><h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Your orders</h1><p className="mt-2 text-sm text-muted-foreground">Track deliveries and revisit your favourites.</p></Box><Button component={Link} to="/shop" variant="outlined" sx={{ minHeight: 44 }}>Continue shopping</Button></header>
      {totalOrders === 0 ? (
        <EmptyState title="No orders yet" description="Your orders will appear here after checkout." href="/shop" action="Explore the collection" />
      ) : (
        <Box sx={{
          display: "flex",
          flexDirection: "column",
          "& > :not([hidden]) ~ :not([hidden])": {
            marginTop: "2rem",
            marginBottom: "0px",
          },
        }}>
          {Object.entries(groupedOrders).map(([monthYear, ordersInMonth]) => (
            <section key={monthYear}>
              <h2 className="text-lg font-semibold mb-3 pb-1 border-b border-border">
                {monthYear}
              </h2>
              <Box sx={{
                display: "flex",
                flexDirection: "column",
                "& > :not([hidden]) ~ :not([hidden])": {
                  marginTop: "1rem",
                  marginBottom: "0px",
                },
              }}>
                {ordersInMonth.map((order) => (
                  <Card
                    key={order.id}
                    className="shadow-sm hover:shadow-md transition-shadow"
                  >
                    <CardHeader className="flex flex-row justify-between items-center pb-1 gap-3">
                      <Box sx={{ flexGrow: 1 }}>
                        <CardTitle className="text-base font-semibold flex items-center gap-2">
                          {statusIcon(order.status)}
                          Order #{order.id.slice(-6).toUpperCase()}
                        </CardTitle>
                        <CardDescription className="text-xs">
                          Placed: {format(parseISO(order.date), "PPP")}
                        </CardDescription>
                      </Box>
                      <Box>{statusBadge(order.status)}</Box>
                    </CardHeader>
                    <CardContent className="pt-1 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-1">
                      <Box sx={{ display: "flex", flexDirection: "column", gap: "0.125rem" }}>
                        <span className="text-xs text-muted-foreground">
                          {order.items} item(s)
                        </span>
                        <span className="font-bold text-base text-primary">
                          ₹{order.totalAmount.toFixed(2)}
                        </span>
                      </Box>
                      <Box sx={{ width: "7rem" }}>
                        <Progress value={statusProgress(order.status)} />
                      </Box>
                      <Button
                        size="small"
                        variant="outlined"
                        onClick={() => handleViewDetails(order.id)}
                        disabled={loadingDetails[order.id]}
                        aria-expanded={!!details[order.id]}
                        aria-controls={`order-details-${order.id}`}
                        className="text-xs px-3 py-1 flex items-center gap-1"
                      >
                        {loadingDetails[order.id] ? (
                          <LoaderCircle className="h-3 w-3 animate-spin" />
                        ) : details[order.id] ? (
                          "Hide"
                        ) : (
                          "Details"
                        )}
                        {!loadingDetails[order.id] && (
                          <ChevronDown
                            className={`h-3 w-3 transition-transform duration-200 ${details[order.id] ? "rotate-180" : ""}`}
                          />
                        )}
                      </Button>
                    </CardContent>
                    <OrderHistoryActions orderId={order.id} status={order.status} onCancelled={() => {
                      setOrders(current => current.map(item => item.id === order.id ? { ...item, status: "cancelled" } : item));
                      setDetails(current => {
                        const item = current[order.id];
                        return item ? { ...current, [order.id]: { ...item, orderStatus: "cancelled", status: "cancelled" } } : current;
                      });
                    }} />
                    {detailErrors[order.id] && <Box sx={{ paddingLeft: "1rem", paddingRight: "1rem", paddingBottom: "1rem" }}><ErrorState message={detailErrors[order.id]} onRetry={() => void handleViewDetails(order.id)} /></Box>}

                    {/* Order Details Section - Enhanced Styling and Transition */}
                    <LayoutSlot
                      id={`order-details-${order.id}`}
                      utilityClasses={`border-t border-border dark:border-zinc-700 ${details[order.id] ? "py-4 px-4 md:px-6" : "hidden"}`}
                    >
                      {details[order.id] && ( // Only render content if details are loaded and visible
                        <Box sx={{
                          display: "flex",
                          flexDirection: "column",
                          "& > :not([hidden]) ~ :not([hidden])": {
                            marginTop: "1rem",
                            marginBottom: "0px",
                          },
                          borderRadius: "calc(var(--radius) - 2px)",
                          backgroundColor: "hsl(var(--background))",
                          padding: "1rem",
                          "--tw-shadow": "inset 0 2px 4px 0 rgb(0 0 0 / 0.05)",
                          "--tw-shadow-colored": "inset 0 2px 4px 0 var(--tw-shadow-color)",
                          boxShadow: "var(--tw-ring-offset-shadow, 0 0 #0000), var(--tw-ring-shadow, 0 0 #0000), var(--tw-shadow)",
                          "&:is(.dark *)": { "--tw-bg-opacity": "1", backgroundColor: "rgb(39 39 42 / var(--tw-bg-opacity, 1))" },
                        }}>
                          <Box>
                            <h4 className="font-semibold text-md mb-2 text-foreground dark:text-zinc-100 border-b pb-1 dark:border-zinc-700">
                              Shipping Details
                            </h4>
                            <Box sx={{
                              display: "grid",
                              gridTemplateColumns: "repeat(1, minmax(0, 1fr))",
                              columnGap: "1rem",
                              rowGap: "0.5rem",
                              fontSize: "0.875rem",
                              lineHeight: "1.25rem",
                              [layoutMedia.md]: { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" },
                            }}>
                              <Box sx={{
                                display: "flex",
                                flexDirection: "column",
                                "& > :not([hidden]) ~ :not([hidden])": {
                                  marginTop: "0.125rem",
                                  marginBottom: "0px",
                                },
                              }}>
                                <p className="font-medium text-foreground dark:text-zinc-200">
                                  {details[order.id]?.shippingDetails.name}
                                </p>
                                <p className="text-muted-foreground dark:text-zinc-400">
                                  {details[order.id]?.shippingDetails.address}
                                </p>
                                <p className="text-muted-foreground dark:text-zinc-400">
                                  {details[order.id]?.shippingDetails.city},{" "}
                                  {
                                    details[order.id]?.shippingDetails
                                      .postalCode
                                  }
                                </p>
                                <p className="text-muted-foreground dark:text-zinc-400">
                                  {details[order.id]?.shippingDetails.country}
                                </p>
                              </Box>
                              <Box sx={{
                                display: "flex",
                                flexDirection: "column",
                                "& > :not([hidden]) ~ :not([hidden])": {
                                  marginTop: "0.125rem",
                                  marginBottom: "0px",
                                },
                              }}>
                                <p className="text-muted-foreground dark:text-zinc-400">
                                  Email:{" "}
                                  {details[order.id]?.shippingDetails.email}
                                </p>
                                <TooltipProvider>
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <span className="inline-flex items-center gap-1.5 cursor-default text-muted-foreground dark:text-zinc-400">
                                        Payment:
                                        {(() => {
                                          const pStatus =
                                            typeof details[order.id]
                                              ?.paymentStatus === "object"
                                              ? details[order.id]?.paymentStatus
                                                  ?.status
                                              : details[order.id]
                                                  ?.paymentStatus;
                                          return pStatus === "completed" ||
                                            pStatus === "paid" ? (
                                            <CheckCircle
                                              className="text-green-500"
                                              size={16}
                                            />
                                          ) : (
                                            <LoaderCircle
                                              className="text-yellow-500 animate-spin"
                                              size={16}
                                            />
                                          );
                                        })()}
                                        <span className="capitalize">
                                          {typeof details[order.id]
                                            ?.paymentStatus === "object"
                                            ? details[order.id]?.paymentStatus
                                                ?.status || "pending"
                                            : details[order.id]
                                                ?.paymentStatus || "pending"}
                                        </span>
                                      </span>
                                    </TooltipTrigger>
                                    <TooltipContent className="bg-popover text-popover-foreground dark:bg-zinc-700 dark:text-zinc-200">
                                      {(typeof details[order.id]
                                        ?.paymentStatus === "object"
                                        ? details[order.id]?.paymentStatus
                                            ?.status
                                        : details[order.id]?.paymentStatus) ===
                                        "completed" ||
                                      (typeof details[order.id]
                                        ?.paymentStatus === "object"
                                        ? details[order.id]?.paymentStatus
                                            ?.status
                                        : details[order.id]?.paymentStatus) ===
                                        "paid"
                                        ? "Payment received"
                                        : "Awaiting payment confirmation"}
                                    </TooltipContent>
                                  </Tooltip>
                                </TooltipProvider>
                              </Box>
                            </Box>
                          </Box>

                          <OrderInstructions instructions={details[order.id]?.instructions} />
                          <Box>
                            <h4 className="font-semibold text-md pt-3 mb-2 text-foreground dark:text-zinc-100 border-b pb-1 dark:border-zinc-700">
                              Items Ordered
                            </h4>
                            {details[order.id]?.items?.length ? (
                              <ul className="space-y-3">
                                {details[order.id]?.items.map((item) => (
                                  <li
                                    key={item.id ?? item.productId}
                                    className="flex items-center gap-3 p-2 rounded-md hover:bg-muted/50 dark:hover:bg-zinc-700/50 transition-colors"
                                  >
                                    {!item.box && (
                                      <Image
                                        src={item.imageUrl || "/images/logo.png"}
                                        alt={item.name}
                                        width={50}
                                        height={50}
                                        className="rounded-md object-cover border border-border dark:border-zinc-700"
                                      />
                                    )}
                                    <Box sx={{ display: "flex", flexGrow: 1, flexDirection: "column" }}>
                                      <p className="font-medium text-sm text-foreground dark:text-zinc-200">
                                        {item.name}
                                      </p>
                                      {item.sweetener && <p className="text-sm text-muted-foreground">{sweetenerLabel(item.sweetener)}</p>}<BoxContents box={item.box} />
                                      <p className="text-xs text-muted-foreground dark:text-zinc-400">
                                        Quantity: {item.quantity}
                                      </p>
                                    </Box>
                                    <p className="text-sm font-semibold text-foreground dark:text-zinc-200">
                                      ₹{(item.price * item.quantity).toFixed(2)}
                                    </p>
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <p className="text-sm text-muted-foreground dark:text-zinc-400">
                                No items found in this order.
                              </p>
                            )}
                          </Box>
                        </Box>
                      )}
                    </LayoutSlot>
                  </Card>
                ))}
              </Box>
            </section>
          ))}
        </Box>
      )}
    </Box>
  );
}
