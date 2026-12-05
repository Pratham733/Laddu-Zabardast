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
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { cartLineInput } from "@/packets/cart";
import { SweetenerSelect } from "@/components/sweetener-select";
import { priceProductLine, sweetenerOptions } from "@/lib/sweeteners";
import { formatMoney } from "@/lib/store-display";
import { gstStateCode } from "@/lib/invoice-gst";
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
import { DeliveryEstimate, useCheckoutQuote } from "@/components/delivery-estimate";
import { getCheckoutQuote, pinPattern } from "@/routes/delivery";
import { ApiError } from "@/routes/apiClient";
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
import { checkoutAddressSchema, formSchema, ORDER_INSTRUCTIONS_LIMIT, type FormSchema } from "@/schema";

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
const addressFields = checkoutAddressSchema.keyof().options;
const savedAddressFields = checkoutAddressSchema.omit({ phone: true });

export default function CheckoutPage() {
  const { cart, clearCart, updateSweetener, isInitialised, loadError, retryLoad, syncCart } = useCart();
  const attempt = useRef<{signature: string; id: string} | null>(null);
  const shippingForm = useRef<HTMLFormElement>(null);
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
  const addressEditable = selectedAddress === "new" || Boolean(chosenAddress && !savedAddressFields.safeParse({
    ...chosenAddress, address: chosenAddress.street, country: chosenAddress.country || "India",
  }).success);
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

  const form = useForm<FormSchema>({
    resolver: zodResolver(formSchema),
    mode: "onTouched",
    shouldFocusError: false,
    defaultValues: {
      name: user ? `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim() : "",
      email: user?.email ?? "",
      phone: user?.phone ?? "",
      address: "",
      city: "",
      state: "",
      postalCode: "",
      country: "India",
    },
  });

  const pin = form.watch("postalCode").trim();
  const stateCode = gstStateCode(form.watch("state"));
  const estimate = useCheckoutQuote(pin, stateCode, orderItems.map(cartLineInput));
  const { quote } = estimate;
  const total = quote?.serviceable ? quote.totalPaise / 100 : 0;
  const displayedTotal = quote?.serviceable ? `₹${total.toFixed(2)}` : "—";
  const deliveryAmount = quote?.serviceable
    ? quote.deliveryFee ? `₹${quote.deliveryFee.toFixed(2)}` : "Free"
    : estimate.loading ? "Checking…" : quote || estimate.failed ? "Unavailable" : "Enter PIN code";
  const deliveryStatus = estimate.loading ? "Checking delivery…"
    : quote && !quote.serviceable ? "Delivery is unavailable for this PIN code."
    : !pinPattern.test(pin) ? "Enter a six-digit PIN code to check delivery."
    : !stateCode ? "Enter your delivery state to calculate GST."
    : estimate.failed ? "Could not load your checkout total." : "";
  const gstRows = quote?.serviceable ? [
    { label: "Integrated GST (IGST)", paise: quote.igstPaise },
    { label: "Central GST (CGST)", paise: quote.cgstPaise },
    { label: "State GST (SGST)", paise: quote.sgstPaise },
  ].filter(row => row.paise > 0) : [];
  const orderDisabled = isProcessing || savingAddress || addressLoading || orderItems.length === 0 || unavailable;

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
        country: form.getValues("country") || "India",
      });
    }
  }, [user, form]);

  useEffect(() => {
    if (!selectedAddress) return;
    const address = chosenAddress;
    form.setValue("address", address?.street ?? "");
    form.setValue("city", address?.city ?? "");
    form.setValue("state", address?.state ?? "");
    form.setValue("phone", address?.phone || user?.phone || "");
    form.setValue("postalCode", address?.postalCode ?? "");
    form.setValue("country", address?.country || "India");
    form.clearErrors(["address", "city", "state", "postalCode", "country", "phone"]);
  }, [selectedAddress, chosenAddress, form, user?.phone]);

  const focusInvalidField = (fields?: readonly string[]) => {
    requestAnimationFrame(() => {
      const invalid = shippingForm.current?.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
        'input[aria-invalid="true"]:not(:disabled), textarea[aria-invalid="true"]:not(:disabled)',
      );
      const first = Array.from(invalid ?? []).find(field => !fields || fields.includes(field.name));
      if (!first) return;
      first.focus({ preventScroll: true });
      first.scrollIntoView({ block: "center" });
    });
  };

  const persistAddress = async (address: Address) => {
    const { addresses, addressId } = await saveAddress(address);
    const saved = addresses.find(entry => entry.id === addressId);
    if (!saved || saved.phone !== address.phone) throw new Error("The store could not confirm that your mobile number was saved. Please try again.");
    setSavedAddresses(addresses);
    setSelectedAddress(addressId);
  };

  const handleSaveAddress = async () => {
    setAddressError("");
    setSubmitError("");
    if (!await form.trigger(addressFields)) {
      focusInvalidField(addressFields);
      return;
    }
    setSavingAddress(true);
    try {
      const { address, ...values } = checkoutAddressSchema.parse(form.getValues());
      await persistAddress({ ...chosenAddress, ...values, street: address });
      toast({ title: addressEditable ? "Address saved" : "Mobile number saved" });
    } catch (error) {
      setAddressError(error instanceof Error ? error.message : "Could not save the address.");
    } finally {
      setSavingAddress(false);
    }
  };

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
    if (!checkoutReady || orderDisabled) return;
    if (!quote?.serviceable) {
      if (quote) {
        form.setError("postalCode", { message: "Delivery is unavailable for this PIN code. Choose a different address." });
        focusInvalidField(["postalCode"]);
      } else if (!estimate.loading) {
        setSubmitError("Retry the delivery check to load your order total.");
      }
      return;
    }
    setIsProcessing(true);
    setSubmitError("");

    try {
      const { instructions, ...shippingDetails } = data;
      const lines = (buyNow ? orderItems : await syncCart()).map(cartLineInput);
      const latestQuote = await getCheckoutQuote(shippingDetails.postalCode, shippingDetails.state, lines);
      if (!latestQuote.serviceable || latestQuote.totalPaise !== quote.totalPaise ||
        latestQuote.subtotal !== quote.subtotal || latestQuote.gstPaise !== quote.gstPaise ||
        latestQuote.deliveryFee !== quote.deliveryFee || latestQuote.orderDiscount !== quote.orderDiscount ||
        latestQuote.lineTotalsPaise.some((amount, index) => amount !== quote.lineTotalsPaise[index]) ||
        JSON.stringify(lines) !== JSON.stringify(orderItems.map(cartLineInput))) {
        estimate.retry();
        throw new Error("Checkout details changed. Review the updated total and place your order again.");
      }
      if (chosenAddress && (addressEditable || chosenAddress.phone !== shippingDetails.phone)) {
        const { address, city, state, postalCode, country, phone } = shippingDetails;
        await persistAddress({ ...chosenAddress, street: address, city, state, postalCode, country, phone });
      }
      const orderData = {
        shippingDetails,
        instructions,
        items: lines,
        totalAmount: latestQuote.totalPaise / 100,
        paymentMethod: paymentMethod,
      };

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
      if (orderError instanceof ApiError && orderError.status === 409) estimate.retry();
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
              {orderItems.map((item, index) => (
                <div key={item.id} className="space-y-2 py-3 first:pt-0 last:pb-0">
                  <Row className="items-start justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <p className="break-words font-medium">{item.quantity} × {item.name}</p>
                      <BoxContents box={item.box} />
                    </div>
                    <span className="shrink-0 tabular-nums">{formatMoney(quote ? quote.lineTotalsPaise[index] / 100 : item.price * item.quantity)}</span>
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
                <span>₹{(quote?.subtotal ?? subtotal).toFixed(2)}</span>
              </Row>
              <Row className="justify-between w-full">
                <span>Delivery</span>
                <span>{deliveryAmount}</span>
              </Row>
              {!!quote?.orderDiscount && <Row className="justify-between w-full">
                <span>{quote.offerTitle || "Discount"}</span><span>−₹{quote.orderDiscount.toFixed(2)}</span>
              </Row>}
              {gstRows.map(({ label, paise }) => <Row key={label} className="justify-between w-full gap-2"><span>{label}</span><span>{formatMoney(paise / 100)}</span></Row>)}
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
                  ref={shippingForm}
                  noValidate
                  onSubmit={form.handleSubmit(onSubmit, () => { setSubmitError(""); focusInvalidField(); })}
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
                              autoComplete="name"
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
                              autoComplete="email"
                              placeholder="your.email@example.com"
                              {...field}
                              disabled={isProcessing}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField control={form.control} name="phone" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Mobile number</FormLabel>
                        <FormControl><Input type="tel" autoComplete="tel" placeholder="+919999999999"
                          {...field} disabled={isProcessing || savingAddress || addressLoading} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                  </Box>

                  {/* Address Selection Dropdown */}
                  <div className="mb-3 space-y-2 sm:mb-4">
                    <Label htmlFor="checkout-address" className="text-sm sm:text-base">
                      Select Address
                    </Label>
                    <Select
                      onValueChange={(value) => { if (value) { setSelectedAddress(value); setAddressError(""); } }}
                      value={selectedAddress}
                      disabled={isProcessing || addressLoading || savingAddress}
                    >
                        <SelectTrigger id="checkout-address" className="select-trigger w-full">
                          <SelectValue
                            placeholder={addressLoading ? "Loading addresses…" : "Choose a saved address or add new"}
                            className="select-value w-full"
                          >
                            {chosenAddress ? addressLabel(chosenAddress) : selectedAddress === "new" ? "Add Address" : undefined}
                          </SelectValue>
                        </SelectTrigger>
                      <SelectContent>
                        {savedAddresses.map((addr) => addr.id && (
                          <SelectItem key={addr.id} value={addr.id} className="flex items-center h-12 px-4 text-base">
                            {addressLabel(addr)}
                          </SelectItem>
                        ))}
                        <SelectItem value="new" className="h-12 pl-8 pr-4 text-base">Add address</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <FormField
                    control={form.control}
                    name="address"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Street Address</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="123 Sweet Lane"
                            autoComplete="street-address"
                            {...field}
                            readOnly={!addressEditable}
                            disabled={isProcessing || savingAddress || addressLoading}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <Box className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
                    <FormField
                      control={form.control}
                      name="city"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>City</FormLabel>
                          <FormControl>
                            <Input
                              placeholder="Foodville"
                              autoComplete="address-level2"
                              {...field}
                              readOnly={!addressEditable}
                              disabled={isProcessing || savingAddress || addressLoading}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField control={form.control} name="state" render={({ field }) => (
                      <FormItem>
                        <FormLabel>State</FormLabel>
                        <FormControl><Input {...field} autoComplete="address-level1" placeholder="e.g. Uttar Pradesh"
                          readOnly={!addressEditable} disabled={isProcessing || savingAddress || addressLoading} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField
                      control={form.control}
                      name="postalCode"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>PIN code</FormLabel>
                          <FormControl>
                            <Input
                              placeholder="110001"
                              inputMode="numeric"
                              autoComplete="postal-code"
                              maxLength={6}
                              {...field}
                              readOnly={!addressEditable}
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
                              autoComplete="country-name"
                              {...field}
                              readOnly={!addressEditable}
                              disabled={isProcessing || savingAddress || addressLoading}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </Box>

                  <DeliveryEstimate pin={pin} subtotal={subtotal} {...estimate} />
                  {addressEditable ? (
                    <Button type="button" variant="outlined" disabled={isProcessing || savingAddress} onClick={handleSaveAddress}>
                      {savingAddress ? "Saving address…" : chosenAddress ? "Save address corrections" : "Save address and mobile number"}
                    </Button>
                  ) : chosenAddress && form.watch("phone").trim() !== (chosenAddress.phone ?? "") && (
                    <Button type="button" variant="outlined" disabled={isProcessing || savingAddress} onClick={handleSaveAddress}>
                      {savingAddress ? "Saving mobile number…" : "Save mobile number for this address"}
                    </Button>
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
                        : paymentMethod === "upi" && quote?.serviceable ? `Confirm UPI payment · ${displayedTotal}`
                        : quote?.serviceable ? `Place order · ${displayedTotal}` : "Review delivery details"}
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
