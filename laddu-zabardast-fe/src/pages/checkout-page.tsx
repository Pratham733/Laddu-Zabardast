import { v4 as uuid } from "uuid";
import React, { useEffect, useRef, useState } from "react";
import { CheckoutJourney } from "@/components/checkout-journey";
import { ErrorState } from "@/components/store-feedback";
import { Container, Column, Row, Box } from "@/components/ui/layout";
import { Button } from "@mui/material";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { useForm, FormProvider } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { cartLineInput } from "@/packets/cart";
import { SweetenerSelect } from "@/components/sweetener-select";
import { priceProductLine, sweetenerOptions } from "@/lib/sweeteners";
import { formatMoney } from "@/lib/store-display";
import { BoxContents } from "@/components/box-contents";
import { createOrder } from "@/routes/orders";
import { getAddresses, saveAddress } from "@/routes/address";
import { getProductById } from "@/routes/products";

import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { useCart, useAuth, toast } from "@/hooks";
import { useRouter, useSearchParams } from "next/navigation";
import { LoaderCircle, CreditCard, Landmark } from "lucide-react";
import { DeliveryEstimate, useDeliveryQuote } from "@/components/delivery-estimate";
import { getDeliveryQuote } from "@/routes/delivery";
import Image from "next/image";

import type { Address, CartItem } from "@/models";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Button as SubmitButton } from "@/components/ui/button-new";
import { addressSchema, formSchema, ORDER_INSTRUCTIONS_LIMIT, type FormSchema } from "@/schema";

// Extend JSX.IntrinsicElements
declare global {
  namespace JSX {
    interface IntrinsicElements {
      form: React.DetailedHTMLProps<
        React.FormHTMLAttributes<HTMLFormElement>,
        HTMLFormElement
      >;
      div: React.DetailedHTMLProps<
        React.HTMLAttributes<HTMLDivElement>,
        HTMLDivElement
      >;
      span: React.DetailedHTMLProps<
        React.HTMLAttributes<HTMLSpanElement>,
        HTMLSpanElement
      >;
      img: React.DetailedHTMLProps<
        React.ImgHTMLAttributes<HTMLImageElement>,
        HTMLImageElement
      >;
    }
  }
}

const addressLabel = (address: Address) =>
  [address.label, address.street, address.city, address.postalCode].filter(Boolean).join(", ") +
  (address.isDefault ? " (Default)" : "");

const upiQrUrl = import.meta.env.VITE_UPI_QR_URL?.trim();

export default function CheckoutPage() {
  const { cart, clearCart, updateSweetener, isInitialised, loadError, retryLoad, syncCart } = useCart();
  const attempt = useRef<{signature: string; id: string} | null>(null);
  const params = useSearchParams();
  const buyNow = params.get("buyNow")?.trim() || "";
  const initialSweetener = params.get("sweetener");
  const initialPack = params.get("pack");
  const [directOrder, setDirectOrder] = useState<{ id: string; item?: CartItem }>();
  const directReady = directOrder?.id === buyNow;
  const orderItems = buyNow
    ? (directReady && directOrder.item ? [directOrder.item] : [])
    : cart;
  const subtotal = orderItems.reduce((sum, item) => sum + Math.round(item.price * 100) * item.quantity, 0) / 100;
  const unavailable = orderItems.some(item => item.packUnavailable || item.sweetenerUnavailable);
  const checkoutReady = buyNow ? directReady : isInitialised;
  const { user } = useAuth();
  const router = useRouter();
  const [isClient, setIsClient] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [savedAddresses, setSavedAddresses] = useState<Address[]>([]);
  const [selectedAddress, setSelectedAddress] = useState("");
  const [addressLoading, setAddressLoading] = useState(true);
  const [addressError, setAddressError] = useState("");
  const [savingAddress, setSavingAddress] = useState(false);
  const chosenAddress = savedAddresses.find((address) => address.id === selectedAddress);
  const [savedPhones, setSavedPhones] = useState<string[]>([]);
  const [selectedPhone, setSelectedPhone] = useState(user?.phone ? "profile" : "new"); // 'profile' or 'new'
  const [paymentMethod, setPaymentMethod] = useState<"upi" | "cod">("cod");

  useEffect(() => {
    window.scrollTo(0, 0);
    setIsClient(true);
  }, []);

  useEffect(() => {
    if (!buyNow) return;
    let active = true;
    getProductById(buyNow)
      .then(({ product }) => {
        if (!active) return;
        const choice = sweetenerOptions(product).find(entry => entry.value === initialSweetener)?.value;
        const pack = product.packSizes?.find(size => size.id === initialPack);
        const item = product.id && product.available !== false && product.price > 0 && (!initialPack || pack)
          ? priceProductLine({ ...product, id: product.id }, 1, choice, pack)
          : undefined;
        setDirectOrder({ id: buyNow, item });
      })
      .catch(() => { if (active) setDirectOrder({ id: buyNow }); });
    return () => { active = false; };
  }, [buyNow, initialSweetener, initialPack]);

  useEffect(() => {
    if (!buyNow && isClient && isInitialised && cart.length === 0 && !isProcessing) {
      router.push("/");
    }
  }, [buyNow, cart.length, router, isClient, isProcessing, isInitialised]);

  const userId = user?.userId;
  useEffect(() => {
    if (!userId) return;
    let active = true;
    getAddresses().then(({ addresses }) => {
      if (!active) return;
      const saved = addresses.filter((address) => Boolean(address.id));
      setSavedAddresses(saved);
      setSelectedAddress((current) =>
        current || saved.find((address) => address.isDefault)?.id || saved[0]?.id || "new"
      );
    }).catch(() => {
      if (!active) return;
      setAddressError("Saved addresses could not be loaded. You can enter a new address.");
      setSelectedAddress("new");
    }).finally(() => { if (active) setAddressLoading(false); });
    return () => { active = false; };
  }, [userId]);

  useEffect(() => {
    setSavedPhones(user?.phone ? [user.phone] : []);
  }, [user?.phone]);

  const form = useForm<FormSchema>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: user ? `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim() : "",
      email: user?.email ?? "",
      phone: user?.phone ?? "",
      address: "",
      city: "",
      state: "",
      postalCode: "",
      country: "",
    },
  });

  const pin = form.watch("postalCode").trim();
  const estimate = useDeliveryQuote(pin, subtotal);
  const { quote } = estimate;
  const total = (Math.round(subtotal * 100) + Math.round((quote?.deliveryFee ?? 0) * 100) -
    Math.round((quote?.orderDiscount ?? 0) * 100)) / 100;
  const displayedTotal = quote?.serviceable ? `₹${total.toFixed(2)}` : "—";
  const deliveryAmount = quote?.serviceable
    ? quote.deliveryFee ? `₹${quote.deliveryFee.toFixed(2)}` : "Free"
    : estimate.loading ? "Checking…" : quote || estimate.failed ? "Unavailable" : "Enter PIN code";
  const deliveryStatus = estimate.loading ? "Checking delivery…"
    : quote && !quote.serviceable ? "Delivery is unavailable for this PIN code."
    : !quote ? "Enter a six-digit PIN code to check delivery." : "";
  const orderDisabled = isProcessing || savingAddress || addressLoading || orderItems.length === 0 || unavailable || !quote?.serviceable;

  // Update default values if user loads after form init
  useEffect(() => {
    if (user) {
      form.reset({
        ...form.getValues(),
        name:
          form.getValues("name") ||
          (user ? `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim() : ""),
        email: form.getValues("email") || (user.email ?? ""),
        phone: form.getValues("phone") || (user.phone ?? ""),
        address: form.getValues("address") || "",
        city: form.getValues("city") || "",
        postalCode: form.getValues("postalCode") || "",
        country: form.getValues("country") || "",
      });
    }
  }, [user, form]);

  useEffect(() => {
    if (!selectedAddress) return;
    const address = chosenAddress;
    form.setValue("address", address?.street ?? "");
    form.setValue("city", address?.city ?? "");
    form.setValue("state", address?.state ?? "");
    form.setValue("postalCode", address?.postalCode ?? "");
    form.setValue("country", address?.country ?? "");
    form.clearErrors(["address", "city", "state", "postalCode", "country"]);
  }, [selectedAddress, chosenAddress, form]);

  const handleSaveAddress = async () => {
    const values = form.getValues();
    const parsed = addressSchema.safeParse({
      street: values.address.trim(), city: values.city.trim(), state: values.state?.trim() ?? "",
      postalCode: values.postalCode.trim(), country: values.country.trim(),
    });
    if (!parsed.success) {
      setAddressError(parsed.error.issues[0]?.message ?? "Enter a complete address.");
      return;
    }
    setSavingAddress(true);
    setAddressError("");
    try {
      const { addresses, addressId } = await saveAddress(parsed.data);
      setSavedAddresses(addresses);
      setSelectedAddress(addressId);
      toast({ title: "Address saved" });
    } catch (error) {
      setAddressError(error instanceof Error ? error.message : "Could not save the address.");
    } finally {
      setSavingAddress(false);
    }
  };

  // Effect to update phone field when selectedPhone changes
  useEffect(() => {
    if (selectedPhone === "profile" && savedPhones.length > 0) {
      form.setValue("phone", savedPhones[0] ?? "");
    } else if (selectedPhone === "new") {
      form.setValue("phone", "");
    }
  }, [selectedPhone, savedPhones, form]);

  const onSubmit = async (data: FormSchema) => {
    if (!user) {
      toast({
        title: "Authentication Error",
        description: "Please log in to complete your order.",
        variant: "destructive",
      });
      router.push(`/login?redirect=/checkout`);
      return;
    }
    if (!checkoutReady || orderItems.length === 0 || addressLoading || savingAddress || isProcessing || unavailable || !quote?.serviceable) return;
    setIsProcessing(true);
    setSubmitError("");

    try {
      const { instructions, ...shippingDetails } = data;
      const latestQuote = await getDeliveryQuote(shippingDetails.postalCode, subtotal);
      if (!latestQuote.serviceable || latestQuote.deliveryFee !== quote.deliveryFee || latestQuote.orderDiscount !== quote.orderDiscount) {
        estimate.retry();
        throw new Error("Delivery or offer details changed. Check the updated total before placing your order.");
      }
      const orderData = {
        shippingDetails,
        instructions,
        items: orderItems.map(cartLineInput),
        totalAmount: total,
        paymentMethod: paymentMethod,
      };

      if (!buyNow) {
        const synced = await syncCart();
        const changed = synced.length !== orderItems.length || synced.some((line, index) => {
          const previous = orderItems[index];
          return previous.id !== line.id || previous.quantity !== line.quantity ||
            Math.round(previous.price * 100) !== Math.round(line.price * 100);
        });
        if (changed) throw new Error("Your cart changed. Review the updated prices before placing the order.");
      }
      const signature = JSON.stringify([user?.id, orderData]);
      if (attempt.current?.signature !== signature) {
        attempt.current = {signature, id: uuid()};
      }
      const result = await createOrder({...orderData, requestId: attempt.current.id});
      const { orderId } = result;

      if (!buyNow) clearCart();
      router.push(`/order-confirmation?orderId=${orderId}`);
    } catch (orderError) {
      console.error("Order creation error:", orderError);
      setSubmitError(orderError instanceof Error ? orderError.message : "Your order could not be placed. Please try again. Your cart is still here.");
      setIsProcessing(false);
    }
  };

  if (!buyNow && loadError) return <div className="px-4 py-6"><ErrorState message={loadError} onRetry={retryLoad} /></div>;
  if (buyNow && directReady && !directOrder.item) {
    return <Container className="px-4 py-8 md:px-6 md:py-12">
      <p>This product is unavailable for checkout.</p>
      <Button onClick={() => router.push("/shop")}>Back to shop</Button>
    </Container>;
  }

  if (!isClient || !checkoutReady || (subtotal === 0 && !isProcessing)) {
    return (
      <Container className="px-4 py-8 md:px-6 md:py-12">
        <h1 className="text-3xl font-bold mb-6 text-gradient">
          Loading Checkout...
        </h1>
        <Row className="justify-center items-center py-16">
          <LoaderCircle className="h-12 w-12 animate-spin text-primary" />
        </Row>
      </Container>
    );
  }

  return (
    <Container className="px-4 py-6 md:px-6 md:py-12">
      <CheckoutJourney step={2} />
      <h1 className="text-2xl sm:text-3xl font-bold mb-6 sm:mb-8 text-foreground">
        Delivery &amp; payment
      </h1>
      <Box className="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:gap-8">
        <Box className="min-w-0 lg:col-start-3 lg:row-start-1">
          <Card className="lg:sticky lg:top-20">
            <CardHeader>
              <CardTitle className="text-lg sm:text-xl">Your Order</CardTitle>
            </CardHeader>
            <CardContent className="divide-y lg:max-h-[45vh] lg:overflow-y-auto">
              {orderItems.map((item) => (
                <div key={item.id} className="space-y-2 py-3 first:pt-0 last:pb-0">
                  <Row className="items-start justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <p className="break-words font-medium">{item.quantity} × {item.name}</p>
                      <BoxContents box={item.box} />
                    </div>
                    <span className="shrink-0 tabular-nums">{formatMoney(item.price * item.quantity)}</span>
                  </Row>
                  {!item.box && <SweetenerSelect product={item} value={item.sweetener} unavailable={item.sweetenerUnavailable}
                    disabled={isProcessing || item.packUnavailable} onChange={choice => {
                      setSubmitError("");
                      if (buyNow) setDirectOrder({ id: buyNow, item: priceProductLine(item, item.quantity, choice) });
                      else updateSweetener(item.id, choice);
                    }} />}
                </div>
              ))}
              {unavailable && <p role="alert" className="pt-3 text-sm text-destructive">Choose an available sweetener or remove the unavailable item from your cart.</p>}
              {orderItems.length === 0 && (
                <p className="text-muted-foreground text-center py-4">
                  Your cart is empty.
                </p>
              )}
            </CardContent>
            <CardFooter className="flex-col items-start space-y-2 pt-4 border-t">
              <Row className="justify-between w-full">
                <span>Subtotal</span>
                <span>₹{subtotal.toFixed(2)}</span>
              </Row>
              <Row className="justify-between w-full">
                <span>Delivery</span>
                <span>{deliveryAmount}</span>
              </Row>
              {!!quote?.orderDiscount && <Row className="justify-between w-full">
                <span>{quote.offerTitle || "Discount"}</span><span>−₹{quote.orderDiscount.toFixed(2)}</span>
              </Row>}
              <Separator />
              <Row className="justify-between w-full font-bold text-lg">
                <span>Total</span>
                <span>{displayedTotal}</span>
              </Row>
            </CardFooter>
          </Card>
        </Box>
        <Box className="min-w-0 lg:col-span-2 lg:col-start-1 lg:row-start-1">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg sm:text-xl">
                Shipping Information
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Form {...form}>
                <form
                  onSubmit={form.handleSubmit(onSubmit)}
                  className="space-y-4 pb-28 sm:space-y-6 lg:pb-0"
                >
                  <Box className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
                    <FormField
                      control={form.control}
                      name="name"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Full Name</FormLabel>
                          <FormControl>
                            <Input
                              placeholder="Your Name"
                              {...field}
                              disabled={isProcessing}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="email"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Email Address</FormLabel>
                          <FormControl>
                            <Input
                              type="email"
                              placeholder="your.email@example.com"
                              {...field}
                              disabled={isProcessing}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormItem className="mb-3 sm:mb-4">
                      <FormLabel className="text-sm sm:text-base">
                        Select Mobile Number
                      </FormLabel>
                      <Select
                        onValueChange={(value) => setSelectedPhone(value)}
                        defaultValue={selectedPhone}
                        disabled={isProcessing}
                      >
                        <FormControl>
                          <SelectTrigger className="select-trigger w-full">
                            <SelectValue
                              placeholder="Choose a saved number or add new"
                              className="select-value w-full"
                            />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem
                            value="profile"
                            className="flex items-center h-12 px-4 text-base"
                          >
                            {savedPhones.length > 0
                              ? savedPhones[0]
                              : "No saved number"}
                          </SelectItem>
                          <SelectItem
                            value="new"
                            className="flex items-center h-12 px-4 text-base"
                          >
                            Add New Number
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </FormItem>
                    {selectedPhone === "new" && (
                      <FormField
                        control={form.control}
                        name="phone"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Phone Number</FormLabel>
                            <FormControl>
                              <Input
                                type="tel"
                                placeholder="+919999999999"
                                {...field}
                                disabled={isProcessing}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    )}
                  </Box>

                  {/* Address Selection Dropdown */}
                  <FormItem className="mb-3 sm:mb-4">
                    <Label htmlFor="checkout-address" className="text-sm sm:text-base">
                      Select Address
                    </Label>
                    <Select
                      onValueChange={(value) => { if (value) { setSelectedAddress(value); setAddressError(""); } }}
                      value={selectedAddress}
                      disabled={isProcessing || addressLoading || savingAddress}
                    >
                      <FormControl>
                        <SelectTrigger id="checkout-address" aria-label="Select Address" className="select-trigger w-full">
                          <SelectValue
                            placeholder={addressLoading ? "Loading addresses…" : "Choose a saved address or add new"}
                            className="select-value w-full"
                          >
                            {chosenAddress ? addressLabel(chosenAddress) : selectedAddress === "new" ? "Add Address" : undefined}
                          </SelectValue>
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {savedAddresses.map((addr) => addr.id && (
                          <SelectItem key={addr.id} value={addr.id} className="flex items-center h-12 px-4 text-base">
                            {addressLabel(addr)}
                          </SelectItem>
                        ))}
                        <SelectItem value="new" className="h-12 pl-8 pr-4 text-base">Add address</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormItem>

                  <FormField
                    control={form.control}
                    name="address"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Street Address</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="123 Sweet Lane"
                            {...field}
                            readOnly={selectedAddress !== "new"}
                            disabled={isProcessing || savingAddress || addressLoading}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <Box className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
                    <FormField
                      control={form.control}
                      name="city"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>City</FormLabel>
                          <FormControl>
                            <Input
                              placeholder="Foodville"
                              {...field}
                              readOnly={selectedAddress !== "new"}
                              disabled={isProcessing || savingAddress || addressLoading}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="postalCode"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Postal Code</FormLabel>
                          <FormControl>
                            <Input
                              placeholder="110001"
                              inputMode="numeric"
                              maxLength={6}
                              {...field}
                              readOnly={selectedAddress !== "new"}
                              disabled={isProcessing || savingAddress || addressLoading}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="country"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Country</FormLabel>
                          <FormControl>
                            <Input
                              placeholder="India"
                              {...field}
                              readOnly={selectedAddress !== "new"}
                              disabled={isProcessing || savingAddress || addressLoading}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </Box>

                  <DeliveryEstimate pin={pin} subtotal={subtotal} {...estimate} />
                  {selectedAddress === "new" && (
                    <div className="flex flex-wrap items-end gap-3">
                      <FormField control={form.control} name="state" render={({ field }) => (
                        <FormItem>
                          <FormLabel>State</FormLabel>
                          <FormControl><Input {...field} value={field.value ?? ""} disabled={isProcessing || savingAddress} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                      <Button type="button" variant="outlined" disabled={isProcessing || savingAddress} onClick={handleSaveAddress}>
                        {savingAddress ? "Saving address…" : "Save address"}
                      </Button>
                    </div>
                  )}
                  {addressError && <p role="alert" className="text-sm text-destructive">{addressError}</p>}

                  <Separator className="my-4 sm:my-6" />

                  <FormField
                    control={form.control}
                    name="instructions"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Order instructions (optional)</FormLabel>
                        <FormControl>
                          <Textarea
                            {...field}
                            value={field.value ?? ""}
                            rows={3}
                            placeholder="For example, pack the boxes separately."
                            disabled={isProcessing}
                          />
                        </FormControl>
                        <FormDescription>Up to {ORDER_INSTRUCTIONS_LIMIT} characters.</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <Separator className="my-4 sm:my-6" />

                  {/* Payment Method Selection */}
                  <FormItem className="space-y-2 sm:space-y-3">
                    <FormLabel className="text-base">Payment Method</FormLabel>
                    <FormControl>
                      <RadioGroup
                        onValueChange={(value: "upi" | "cod") =>
                          setPaymentMethod(value)
                        }
                        defaultValue={paymentMethod}
                        className="flex flex-col space-y-1 sm:flex-row sm:space-y-0 sm:space-x-4"
                      >
                        {upiQrUrl && (
                          <FormItem className="flex items-center space-x-3 space-y-0">
                            <FormControl>
                              <RadioGroupItem value="upi" id="upi" />
                            </FormControl>
                            <FormLabel htmlFor="upi" className="font-normal flex items-center">
                              <CreditCard className="mr-2 h-5 w-5 text-primary" />
                              UPI / QR Code
                            </FormLabel>
                          </FormItem>
                        )}
                        <FormItem className="flex items-center space-x-3 space-y-0">
                          <FormControl>
                            <RadioGroupItem value="cod" id="cod" />
                          </FormControl>
                          <FormLabel
                            htmlFor="cod"
                            className="font-normal flex items-center"
                          >
                            <Landmark className="mr-2 h-5 w-5 text-green-600" />{" "}
                            Cash on Delivery
                          </FormLabel>
                        </FormItem>
                      </RadioGroup>
                    </FormControl>
                    <FormMessage />
                  </FormItem>

                  {/* QR Code Payment Section - Conditional */}
                  {paymentMethod === "upi" && upiQrUrl && quote?.serviceable && (
                    <Column className="my-6 p-6 border rounded-md bg-card items-center shadow-sm transition-all duration-300 ease-in-out">
                      <CardTitle className="text-xl mb-4 text-center">
                        Pay {displayedTotal} with UPI
                      </CardTitle>
                      <Box className="mb-4 p-2 border rounded-md inline-block bg-background">
                        <Image
                          src={upiQrUrl}
                          alt="QR Code for Payment"
                          width={250}
                          height={250}
                          className="rounded-md"
                          data-ai-hint="qr code payment"
                        />
                      </Box>
                      <p className="text-sm text-muted-foreground mt-2 text-center">
                        Scan the QR code with your payment app. After paying, submit the order for payment verification.
                      </p>
                    </Column>
                  )}

                  <div className="fixed inset-x-0 bottom-[var(--mobile-nav-height,0px)] z-30 mx-auto space-y-2 border-t bg-background px-4 pb-3 pt-2 lg:static lg:border-0 lg:px-0 lg:pb-0">
                    {submitError && <p role="alert" className="rounded-lg border border-destructive/25 bg-destructive/5 p-2 text-sm text-destructive">{submitError}</p>}
                    {estimate.failed ? <p role="status" className="text-center text-sm text-muted-foreground">
                      Couldn’t check delivery. <button type="button" className="underline" onClick={estimate.retry}>Retry delivery check</button>
                    </p> : deliveryStatus && <p role="status" className="text-center text-sm text-muted-foreground">{deliveryStatus}</p>}
                    <SubmitButton type="submit" className="min-h-12 w-full whitespace-normal text-base" disabled={orderDisabled}>
                      {isProcessing ? <><LoaderCircle className="h-4 w-4 animate-spin" /> Placing order…</>
                        : `${paymentMethod === "upi" ? "Confirm UPI payment" : "Place order"}${quote?.serviceable ? ` · ${displayedTotal}` : ""}`}
                    </SubmitButton>
                  </div>
                </form>
              </Form>
            </CardContent>
          </Card>
        </Box>


      </Box>
    </Container>
  );
}
