import { ORDER_INSTRUCTIONS_LIMIT, pinPattern } from "@/constants/delivery";
import Box from "@mui/material/Box";
import { layoutMedia, storefrontContainer } from "@/constants/layout";
import { v4 as uuid } from "uuid";
import { useEffect, useRef, useState } from "react";
import { CheckoutSummary } from "@/components/checkout/checkout-summary";
import { CheckoutPayment, type PaymentMethod } from "@/components/checkout/checkout-payment";
import { CheckoutAddressFields, CheckoutContactFields, SavedAddressSelect } from "@/components/checkout/shipping-fields";
import { CheckoutJourney } from "@/components/checkout-journey";
import { ErrorState } from "@/components/store-feedback";

import { Button } from "@mui/material";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { cartLineInput } from "@/packets/cart";
import { priceProductLine, sweetenerOptions } from "@/lib/sweeteners";
import { pinStateOptions, stateForAddress } from "@/lib/pin-state";
import { gstStateCode } from "@/lib/invoice-gst";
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
import { LoaderCircle } from "lucide-react";
import { DeliveryEstimate, useCheckoutQuote } from "@/components/delivery-estimate";
import { getCheckoutQuote } from "@/routes/delivery";
import { ApiError } from "@/routes/apiClient";

import type { Address, CartItem } from "@/models";
import { Button as SubmitButton } from "@/components/ui/button-new";
import { checkoutAddressSchema, formSchema, type FormSchema } from "@/schema";

const addressFields = checkoutAddressSchema.keyof().options;
const savedAddressFields = checkoutAddressSchema.omit({ phone: true });

export default function CheckoutPage() {
  const { cart, clearCart, updateSweetener, isInitialised, loadError, retryLoad, syncCart } = useCart();
  const attempt = useRef<{signature: string; id: string} | null>(null);
  const shippingForm = useRef<HTMLFormElement>(null);
  const pageHeading = useRef<HTMLHeadingElement>(null);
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
  const [isProcessing, setIsProcessing] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [savedAddresses, setSavedAddresses] = useState<Address[]>([]);
  const [selectedAddress, setSelectedAddress] = useState("");
  const [addressLoading, setAddressLoading] = useState(true);
  const [addressError, setAddressError] = useState("");
  const [savingAddress, setSavingAddress] = useState(false);
  const chosenAddress = savedAddresses.find((address) => address.id === selectedAddress);
  const savedAddressComplete = chosenAddress && savedAddressFields.safeParse({
    ...chosenAddress, address: chosenAddress.street, country: chosenAddress.country || "India",
  }).success && stateForAddress(chosenAddress.postalCode, chosenAddress.state);
  const addressEditable = selectedAddress === "new" || Boolean(chosenAddress && !savedAddressComplete);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cod");
  const [isPayment, setIsPayment] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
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
    if (!buyNow && isInitialised && cart.length === 0 && !isProcessing) {
      router.push("/");
    }
  }, [buyNow, cart.length, router, isProcessing, isInitialised]);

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
    : !pinStateOptions(pin).length ? "PIN code not found."
    : !stateCode ? "Select the state for this PIN code."
    : estimate.failed ? "Could not load your checkout total." : "";
  const addressBusy = isProcessing || savingAddress || addressLoading;
  const orderDisabled = addressBusy || orderItems.length === 0 || unavailable;
  const paymentAddress = isPayment ? form.getValues() : undefined;

  useEffect(() => {
    if (!selectedAddress) return;
    const address = chosenAddress;
    form.setValue("address", address?.street ?? "");
    form.setValue("city", address?.city ?? "");
    form.setValue("state", stateForAddress(address?.postalCode ?? "", address?.state));
    form.setValue("phone", address?.phone || user?.phone || "");
    form.setValue("postalCode", address?.postalCode ?? "");
    form.setValue("country", address?.country || "India");
    form.clearErrors(["address", "city", "state", "postalCode", "country", "phone"]);
  }, [selectedAddress, chosenAddress, form, user?.phone]);

  const focusInvalidField = (fields: readonly string[]) => {
    requestAnimationFrame(() => {
      const inputs = shippingForm.current?.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
        "select[name]:not(:disabled), input[name]:not(:disabled), textarea[name]:not(:disabled)",
      );
      const first = Array.from(inputs ?? []).find(field => fields.includes(field.name));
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

  const showPaymentStep = (show: boolean) => {
    setSubmitError("");
    setIsPayment(show);
    requestAnimationFrame(() => {
      pageHeading.current?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    });
  };

  const handleSaveAddress = async () => {
    setAddressError("");
    setSubmitError("");
    if (!await form.trigger(addressFields)) {
      focusInvalidField(addressFields.filter(field => form.getFieldState(field).invalid));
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
        setIsPayment(false);
        form.setError("postalCode", { message: "Delivery is unavailable for this PIN code. Choose a different address." });
        focusInvalidField(["postalCode"]);
      } else if (!estimate.loading) {
        setSubmitError("Retry the delivery check to load your order total.");
      }
      return;
    }
    if (!isPayment) {
      showPaymentStep(true);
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
      if (chosenAddress && (addressEditable || chosenAddress.phone !== shippingDetails.phone || chosenAddress.state !== shippingDetails.state)) {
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

  if (!buyNow && loadError) return <Box sx={{ paddingLeft: "1rem", paddingRight: "1rem", paddingTop: "1.5rem", paddingBottom: "1.5rem" }}><ErrorState message={loadError} onRetry={retryLoad} /></Box>;
  if (buyNow && directReady && !directOrder.item) {
    return <Box sx={[storefrontContainer, {
      [layoutMedia.md]: {
        px: "1.5rem",
        py: "3rem",
      },
      px: "1rem",
      py: "2rem",
    }]}>
      <p>This product is unavailable for checkout.</p>
      <Button onClick={() => router.push("/shop")}>Back to shop</Button>
    </Box>;
  }

  if (!checkoutReady || (subtotal === 0 && !isProcessing)) {
    return (
      <Box sx={[storefrontContainer, {
        [layoutMedia.md]: {
          px: "1.5rem",
          py: "3rem",
        },
        px: "1rem",
        py: "2rem",
      }]}>
        <h1 className="text-3xl font-bold mb-6 text-gradient">
          Loading Checkout...
        </h1>
        <Box sx={{
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          py: "4rem",
        }}>
          <LoaderCircle className="h-12 w-12 animate-spin text-primary" />
        </Box>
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
      py: "1.5rem",
    }]}>
      <CheckoutJourney step={isPayment ? 3 : 2} />
      <h1 ref={pageHeading} tabIndex={-1} className="text-2xl sm:text-3xl font-bold mb-6 sm:mb-8 text-foreground">
        {isPayment ? "Payment" : "Delivery"}
      </h1>
      <Box sx={{
        display: "grid",
        gridTemplateColumns: "repeat(1, minmax(0, 1fr))",
        gap: "1rem",
        [layoutMedia.lg]: { gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "2rem" },
      }}>
        <CheckoutSummary
          orderItems={orderItems}
          quote={quote}
          subtotal={subtotal}
          unavailable={unavailable}
          isProcessing={isPayment || isProcessing}
          deliveryAmount={deliveryAmount}
          displayedTotal={displayedTotal}
          onSweetenerChange={(item, choice) => {
            setSubmitError("");
            if (buyNow) setDirectOrder({ id: buyNow, item: priceProductLine(item, item.quantity, choice) });
            else updateSweetener(item.id, choice);
          }}
        />
        <Box sx={{
          minWidth: "0px",
          [layoutMedia.lg]: { gridColumn: "span 2 / span 2", gridColumnStart: "1", gridRowStart: "1" },
        }}>
          <Card>
            <CardHeader>
              <CardTitle className="text-lg sm:text-xl">
                {isPayment ? "Payment details" : "Shipping Information"}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Form {...form}>
                <form
                  ref={shippingForm}
                  noValidate
                  onSubmit={form.handleSubmit(onSubmit, errors => {
                    setSubmitError("");
                    setIsPayment(false);
                    focusInvalidField(Object.keys(errors));
                  })}
                  className="space-y-4 pb-28 sm:space-y-6 lg:pb-0"
                >
                  <Box hidden={isPayment} className="space-y-4 sm:space-y-6">
                    <CheckoutContactFields processing={isProcessing} addressBusy={addressBusy} />
                    <SavedAddressSelect addresses={savedAddresses} chosenAddress={chosenAddress}
                      selectedAddress={selectedAddress} loading={addressLoading} disabled={addressBusy}
                      onSelect={value => { if (value) { setSelectedAddress(value); setAddressError(""); } }} />
                    <CheckoutAddressFields disabled={addressBusy} readOnly={!addressEditable} />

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

                  </Box>

                  {paymentAddress && <>
                    <Box className="space-y-1 break-words rounded-lg border p-3 text-sm">
                      <p className="font-semibold">Deliver to {paymentAddress.name}</p>
                      <p>{paymentAddress.address}, {paymentAddress.city}, {paymentAddress.state} {paymentAddress.postalCode}</p>
                      <p>{paymentAddress.phone}</p>
                      <SubmitButton type="button" variant="outline" className="mt-2" disabled={isProcessing}
                        onClick={() => showPaymentStep(false)}>Edit delivery address</SubmitButton>
                    </Box>
                    <fieldset disabled={isProcessing}>
                      <CheckoutPayment paymentMethod={paymentMethod} setPaymentMethod={setPaymentMethod}
                        canPay={quote?.serviceable === true} displayedTotal={displayedTotal} />
                    </fieldset>
                  </>}

                  <Box sx={{
                    position: "fixed",
                    left: "0px",
                    right: "0px",
                    bottom: "var(--mobile-nav-height,0px)",
                    zIndex: 30,
                    mx: "auto",
                    "& > :not([hidden]) ~ :not([hidden])": {
                      marginTop: "0.5rem",
                      marginBottom: "0px",
                    },
                    borderTopWidth: "1px",
                    backgroundColor: "hsl(var(--background))",
                    px: "1rem",
                    paddingBottom: "0.75rem",
                    paddingTop: "0.5rem",
                    [layoutMedia.lg]: { position: "static", borderWidth: "0px", paddingLeft: "0px", paddingRight: "0px", paddingBottom: "0px" },
                  }}>
                    {submitError && <p role="alert" className="rounded-lg border border-destructive/25 bg-destructive/5 p-2 text-sm text-destructive">{submitError}</p>}
                    {estimate.failed ? <p role="status" className="text-center text-sm text-muted-foreground">
                      Couldn’t check delivery. <button type="button" className="underline" onClick={estimate.retry}>Retry delivery check</button>
                    </p> : deliveryStatus && <p role="status" className="text-center text-sm text-muted-foreground">{deliveryStatus}</p>}
                    <SubmitButton type="submit" className="min-h-12 w-full whitespace-normal text-base"
                      disabled={orderDisabled || estimate.loading || (isPayment && !quote?.serviceable)}>
                      {isProcessing ? <><LoaderCircle className="h-4 w-4 animate-spin" /> Placing order…</>
                        : !isPayment ? "Continue to payment"
                        : paymentMethod === "upi" ? `Confirm UPI payment · ${displayedTotal}`
                        : `Place order · ${displayedTotal}`}
                    </SubmitButton>
                  </Box>
                </form>
              </Form>
            </CardContent>
          </Card>
        </Box>


      </Box>
    </Box>
  );
}
