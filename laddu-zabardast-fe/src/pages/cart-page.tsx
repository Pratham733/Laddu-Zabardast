import Box from "@mui/material/Box";
import { layoutMedia } from "@/constants/layout";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Image from "next/image";
import { ArrowRight, ArrowLeft, Minus, Package, Plus, Trash2, Truck } from "lucide-react";
import { useCart, toast } from "@/hooks";
import { Button } from "@/components/ui/button-new";
import { Input } from "@/components/ui/input";
import { SweetenerSelect } from "@/components/sweetener-select";
import { BoxContents } from "@/components/box-contents";
import { CheckoutJourney } from "@/components/checkout-journey";
import { EmptyState, ErrorState, LoadingState } from "@/components/store-feedback";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { formatMoney } from "@/lib/store-display";

function QuantityControl({ quantity, name, onChange }: { quantity: number; name: string; onChange: (quantity: number) => void }) {
  const [draft, setDraft] = useState(String(quantity));
  useEffect(() => setDraft(String(quantity)), [quantity]);
  const parsed = Number(draft);
  const valid = Number.isSafeInteger(parsed) && parsed > 0;
  const commit = () => { const next = valid ? parsed : quantity;setDraft(String(next));if (next !== quantity) onChange(next); };
  const adjust = (delta: number) => { const next = Math.max(1, (valid ? parsed : quantity) + delta);setDraft(String(next));onChange(next); };
  return <Box sx={{
    display: "flex",
    alignItems: "center",
    overflow: "hidden",
    borderRadius: "var(--radius)",
    borderWidth: "1px",
    backgroundColor: "hsl(var(--background))",
  }}>
    <Button variant="ghost" className="h-11 w-11 shrink-0 rounded-none px-0" aria-label={`Decrease quantity of ${name}`} disabled={(valid ? parsed : quantity) <= 1} onClick={() => adjust(-1)}><Minus /></Button>
    <Input type="number" inputMode="numeric" min="1" step="1" aria-label={`Quantity for ${name}`} className="h-11 w-12 rounded-none border-x border-y-0 px-1 text-center shadow-none focus-visible:ring-inset" value={draft} onChange={e => setDraft(e.target.value)} onBlur={commit} onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }} />
    <Button variant="ghost" className="h-11 w-11 shrink-0 rounded-none px-0" aria-label={`Increase quantity of ${name}`} onClick={() => adjust(1)}><Plus /></Button>
  </Box>;
}

export default function CartPage() {
  const { cart, removeFromCart, updateQuantity, updateSweetener, getCartTotal, clearCart, isInitialised, loadError, saveError, retryLoad, syncCart } = useCart();
  const [confirmClear, setConfirmClear] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const total = getCartTotal();
  const count = cart.reduce((sum, item) => sum + item.quantity, 0);
  const unavailable = cart.some(item => item.packUnavailable || item.sweetenerUnavailable);
  const checkoutLabel = "Continue to delivery & payment";
  const checkoutClass = "min-h-11 whitespace-normal rounded-lg bg-orange-700 px-3 text-center text-white hover:bg-orange-800";
  const checkout = unavailable
    ? <Button className={checkoutClass} disabled>{checkoutLabel}</Button>
    : <Button asChild className={checkoutClass}><Link to="/checkout">{checkoutLabel}<ArrowRight aria-hidden="true" /></Link></Button>;
  return <Box sx={{
    mx: "auto",
    maxWidth: "72rem",
    px: "1rem",
    paddingTop: "1rem",
    paddingBottom: "7rem",
    [layoutMedia.sm]: { paddingLeft: "1.5rem", paddingRight: "1.5rem", paddingTop: "1.5rem", paddingBottom: "1.5rem" },
    [layoutMedia.lg]: { paddingBottom: "1.5rem" },
  }}>
    <CheckoutJourney step={1} />
    <header className="mb-6 flex flex-wrap items-center justify-between gap-3"><Box><h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Your Shopping Cart</h1>{isInitialised && <p className="mt-2 text-sm text-muted-foreground">{count} {count === 1 ? "item" : "items"} selected</p>}</Box><Button asChild variant="ghost" className="h-11"><Link to="/shop"><ArrowLeft />Continue shopping</Link></Button></header>
    {loadError ? <ErrorState message={loadError} onRetry={retryLoad} /> : !isInitialised ? <LoadingState label="Loading your cart…" /> : cart.length === 0 ? <EmptyState title="Your Cart is Empty" description="Pick a favourite from the collection or create a laddu box of your own." href="/shop" action="Start shopping" /> : <>
      {unavailable && <p role="alert" className="mb-4 rounded-lg border p-3 text-sm text-destructive">Choose an available sweetener or remove the unavailable item to continue.</p>}
      {saveError && <Box role="alert" sx={{
        marginBottom: "1rem",
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "0.75rem",
        borderRadius: "0.75rem",
        borderWidth: "1px",
        borderColor: "rgb(251 191 36 / 0.4)",
        backgroundColor: "rgb(245 158 11 / 0.05)",
        padding: "1rem",
        fontSize: "0.875rem",
        lineHeight: "1.25rem",
      }}><p>{saveError}</p><Button variant="outline" className="h-11" disabled={retrying} onClick={() => { setRetrying(true);void syncCart().catch(() => {}).finally(() => setRetrying(false)); }}>{retrying ? "Saving…" : "Retry saving"}</Button></Box>}
      <Box sx={{
        display: "grid",
        alignItems: "flex-start",
        gap: "1.5rem",
        [layoutMedia.lg]: { gridTemplateColumns: "minmax(0,1fr) 320px" },
      }}>
        <section aria-label="Cart items" className="min-w-0">
          <Box sx={{
            "& > :not([hidden]) ~ :not([hidden])": {
              "--tw-divide-y-reverse": "0",
              borderTopWidth: "calc(1px * calc(1 - var(--tw-divide-y-reverse)))",
              borderBottomWidth: "calc(1px * var(--tw-divide-y-reverse))",
            },
            overflow: "hidden",
            borderRadius: "0.75rem",
            borderWidth: "1px",
            backgroundColor: "hsl(var(--card))",
          }}>{cart.map(item => <article key={item.id} className="p-4 sm:p-5">
            <Box sx={{ display: "flex", alignItems: "flex-start", gap: "0.75rem", [layoutMedia.sm]: { gap: "1rem" } }}>
              {item.box ? <Box sx={{
                display: "grid",
                height: "5rem",
                width: "5rem",
                flexShrink: 0,
                placeItems: "center",
                borderRadius: "0.75rem",
                backgroundColor: "rgb(234 88 12 / 0.1)",
              }}><Package className="h-8 w-8 text-orange-700 dark:text-orange-400" /></Box> : <Link to={`/product/${encodeURIComponent(item.productId ?? item.id)}`}><Image src={item.imageUrl} alt={item.name} width={80} height={80} className="h-20 w-20 shrink-0 rounded-xl border object-cover" /></Link>}
              <Box sx={{ minWidth: "0px", flex: "1 1 0%" }}><h2 className="break-words text-sm font-semibold sm:text-base">{item.name}</h2><BoxContents box={item.box} /><p className="mt-1 text-sm text-muted-foreground">{formatMoney(item.price)} each</p></Box>
              <Button variant="ghost" className="h-11 w-11 shrink-0 px-0 text-muted-foreground hover:text-destructive" aria-label={`Remove ${item.name}`} onClick={() => { removeFromCart(item.id);toast({ title: `${item.name} removed from cart` }); }}><Trash2 /></Button>
            </Box>
            <Box sx={{
              marginTop: "1rem",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "0.75rem",
            }}><QuantityControl name={item.name} quantity={item.quantity} onChange={value => updateQuantity(item.id, value)} /><p className="font-semibold tabular-nums">{formatMoney(item.price * item.quantity)}</p></Box>
            {!item.box && <Box sx={{ marginTop: "0.75rem" }}><SweetenerSelect product={item} value={item.sweetener}
              unavailable={item.sweetenerUnavailable} disabled={item.packUnavailable} onChange={choice => updateSweetener(item.id, choice)} /></Box>}
            {item.packUnavailable && <p className="mt-2 text-sm text-destructive">This size is no longer available.</p>}
          </article>)}</Box>
          <Button variant="ghost" className="mt-3 h-11 text-destructive" onClick={() => setConfirmClear(true)}><Trash2 />Clear cart</Button>
        </section>
        <aside className="rounded-xl border bg-card p-5 lg:sticky lg:top-20" aria-label="Order summary"><h2 className="mb-4 text-lg font-semibold">Order Summary</h2><dl className="space-y-3 text-sm"><Box sx={{ display: "flex", justifyContent: "space-between", gap: "0.5rem" }}><dt>Subtotal</dt><dd className="tabular-nums">{formatMoney(total)}</dd></Box><Box sx={{ display: "flex", justifyContent: "space-between", gap: "0.5rem" }}><dt>Delivery</dt><dd>Calculated at checkout</dd></Box></dl><p className="my-4 flex items-center gap-2 text-xs text-muted-foreground"><Truck className="h-4 w-4" />Cash on delivery is available at checkout.</p><Box sx={{ display: "none", [layoutMedia.lg]: { display: "grid" } }}>{checkout}</Box></aside>
      </Box>
      <Box sx={{
        position: "fixed",
        left: "0px",
        right: "0px",
        bottom: "var(--mobile-nav-height,0px)",
        zIndex: 30,
        display: "grid",
        gridTemplateColumns: "auto minmax(0,1fr)",
        alignItems: "center",
        gap: "0.75rem",
        borderTopWidth: "1px",
        backgroundColor: "hsl(var(--background))",
        px: "1rem",
        py: "0.75rem",
        [layoutMedia.lg]: { display: "none" },
      }}><Box><p className="text-xs text-muted-foreground">Subtotal</p><p className="text-lg font-bold tabular-nums">{formatMoney(total)}</p></Box><Box sx={{ display: "grid", justifySelf: "end" }}>{checkout}</Box></Box>
    </>}
    <Dialog open={confirmClear} onOpenChange={setConfirmClear}><DialogContent className="w-[calc(100%_-_2rem)] rounded-2xl"><DialogHeader><DialogTitle>Clear your cart?</DialogTitle><DialogDescription>All selected products and custom boxes will be removed from your cart.</DialogDescription></DialogHeader><Box sx={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}><Button variant="outline" className="h-11" onClick={() => setConfirmClear(false)}>Keep shopping</Button><Button className="h-11 bg-orange-700 text-white hover:bg-orange-800" onClick={() => { clearCart();setConfirmClear(false); }}>Clear cart</Button></Box></DialogContent></Dialog>
  </Box>;
}
