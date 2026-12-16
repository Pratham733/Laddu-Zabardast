import { pinPattern } from "@/constants/delivery";
import Box from "@mui/material/Box";
import { useCallback, useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { formatMoney } from "@/lib/store-display";
import { getCheckoutQuote, getDeliveryQuote, type CheckoutQuote, type DeliveryQuote } from "@/routes/delivery";
import type { CartLineInput } from "@/packets/cart";

type Estimate<T extends DeliveryQuote> = { quote?: T; loading: boolean; failed?: boolean; retry: () => void };

function useEstimate<T extends DeliveryQuote>(
  inputKey: string | undefined,
  loadQuote: (signal: AbortSignal) => Promise<T>,
): Estimate<T> {
  const [result, setResult] = useState<{ key: string; quote?: T; failed?: boolean }>();
  const [attempt, setAttempt] = useState(0);
  const key = inputKey ? `${inputKey}:${attempt}` : undefined;

  useEffect(() => {
    if (!key) return;
    const request = new AbortController();
    const timer = setTimeout(() => {
      loadQuote(request.signal)
        .then(quote => { if (!request.signal.aborted) setResult({ key, quote }); })
        .catch(() => { if (!request.signal.aborted) setResult({ key, failed: true }); });
    }, 180);
    return () => { clearTimeout(timer); request.abort(); };
  }, [key, loadQuote]);

  const current = result?.key === key ? result : undefined;
  return { quote: current?.quote, loading: !!key && !current, failed: current?.failed, retry: () => setAttempt(value => value + 1) };
}

export function useDeliveryQuote(pin: string, subtotal: number) {
  const loadQuote = useCallback((signal: AbortSignal) => getDeliveryQuote(pin, subtotal, signal), [pin, subtotal]);
  return useEstimate(pinPattern.test(pin) ? `${pin}:${subtotal}` : undefined, loadQuote);
}

export function useCheckoutQuote(pin: string, state: string | undefined, items: CartLineInput[]): Estimate<CheckoutQuote> {
  const selection = JSON.stringify(items);
  const loadQuote = useCallback((signal: AbortSignal) =>
    getCheckoutQuote(pin, state ?? "", JSON.parse(selection) as CartLineInput[], signal), [pin, state, selection]);
  const key = pinPattern.test(pin) && state && items.length ? `${pin}:${state}:${selection}` : undefined;
  return useEstimate(key, loadQuote);
}

export function DeliveryEstimate({ pin, subtotal, quote, loading, failed, retry }: {
  pin: string;
  subtotal: number;
} & Estimate<DeliveryQuote>) {
  const offer = quote?.offers.filter(rule => rule.minimum > subtotal)
    .sort((a, b) => a.minimum - b.minimum)[0];
  if (!pin) return null;
  return <Box sx={{
    "& > :not([hidden]) ~ :not([hidden])": {
      marginTop: "0.25rem",
      marginBottom: "0px",
    },
    fontSize: "0.875rem",
    lineHeight: "1.25rem",
    color: "hsl(var(--muted-foreground))",
  }} aria-live="polite">
    {!pinPattern.test(pin) ? <p>Enter a six-digit Indian PIN code.</p> :
      loading ? <p>Checking delivery…</p> :
      failed ? <p>Couldn’t check delivery. <button type="button" className="underline" onClick={retry}>Try again</button></p> :
      quote && !quote.serviceable ? <p className="text-destructive">Delivery is unavailable for this PIN code.</p> :
      quote && <>
        <p>{quote.zone ? `${quote.zone} · ` : ""}{quote.minDays === null ? "Delivery date unavailable" :
          quote.minDays === 1 && quote.maxDays === 1 ? "Estimated delivery in 1 day" :
            `Estimated delivery in ${quote.minDays === quote.maxDays ? quote.minDays : `${quote.minDays}–${quote.maxDays}`} days`}</p>
        <p>{quote.deliveryFee === 0 ? "Free delivery" : `Delivery fee ${formatMoney(quote.deliveryFee)}`}</p>
        {quote.offerTitle ? <p className="font-medium text-foreground">{quote.offerTitle} applied</p> :
          offer && <p>{offer.title} on orders of {formatMoney(offer.minimum)} or more.</p>}
      </>}
  </Box>;
}

export function ProductDeliveryCheck({ price }: { price: number }) {
  const [pin, setPin] = useState("");
  const estimate = useDeliveryQuote(pin, price);
  return <Box sx={{
    my: "1rem",
    "& > :not([hidden]) ~ :not([hidden])": {
      marginTop: "0.5rem",
      marginBottom: "0px",
    },
  }}>
    <label htmlFor="product-delivery-pin" className="block text-sm font-medium">Check delivery PIN code</label>
    <Input id="product-delivery-pin" inputMode="numeric" maxLength={6} autoComplete="postal-code"
      placeholder="Enter PIN code" className="h-11 max-w-xs" value={pin}
      onChange={event => setPin(event.target.value.replace(/[^0-9]/g, ""))} />
    <DeliveryEstimate pin={pin} subtotal={price} {...estimate} />
  </Box>;
}
