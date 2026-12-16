import Box from "@mui/material/Box";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Image from "next/image";
import { Loader2, ImagePlus } from "lucide-react";
import { FoodDetailsEditor } from "./food-details-editor";
import { SWEETENERS, type FoodDetails, type Product, type SweetenerPrices, type VariantFoodDetails } from "@/models/product";
import { uploadProductImage } from "@/routes/products";
import { Button } from "@/components/ui/button-new";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { errorMessage } from "@/lib/store-display";
import { boxPieceCount, ladduPiecePriceLabel } from "@/lib/laddu-box-pricing";

interface Props { product: Product | null; onClose: () => void; onSave: (value: Omit<Product, "id">) => Promise<void> }
interface Quantity { type: "" | "box" | "weight"; value: string }
const imageExtensions = /\.(jpe?g|png|webp)$/i;
const maxImageSize = 10 * 1024 * 1024;
const addOnOptions = ["jaggery", "honey", "sugarfree"] as const;
export const adminSelect = "h-11 w-full rounded-lg border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50";
export const adminAction = "h-11 rounded-lg bg-orange-700 text-white shadow-none hover:bg-orange-800";

function readQuantity(label: string): Quantity {
  const count = boxPieceCount(label);
  if (count) return { type: "box", value: String(count) };
  const weight = /^(\d*\.?\d+)\s*(kg|g)$/i.exec(label.trim());
  if (weight) {
    const kilograms = Number(weight[1]) / (weight[2].toLowerCase() === "g" ? 1000 : 1);
    if (kilograms > 0 && Number.isFinite(kilograms)) return { type: "weight", value: String(kilograms) };
  }
  return { type: "", value: "" };
}

export function ProductEditor({ product, onClose, onSave }: Props) {
  const [values, setValues] = useState({ name: product?.name || "", price: String(product?.price ?? ""), category: product?.category || "laddu", description: product?.description || "", imageUrl: product?.imageUrl || "", available: product?.available !== false, bestSeller: !!product?.bestSeller, newArrival: !!product?.newArrival });
  const [editedQuantity, setEditedQuantity] = useState<Quantity>();
  const [packs, setPacks] = useState(() => (product?.packSizes ?? []).map(size => ({ ...size, price: String(size.price) })));
  const [hsn, setHSN] = useState(product?.invoiceTax?.hsn ?? "");
  const [gstRate, setGSTRate] = useState(String(product?.invoiceTax?.gstRate ?? ""));
  const savedLabel = product?.weight ?? "";
  const isLaddu = values.category === "laddu";
  const enteredQuantity = editedQuantity ?? readQuantity(savedLabel);
  const quantity: Quantity = isLaddu && enteredQuantity.type !== "box" ? { type: "box", value: "" } : enteredQuantity;
  const pieceCount = quantity.type === "box" ? boxPieceCount(`Box of ${quantity.value}`) : undefined;
  const basePrice = Number(values.price);
  const [variantPrices, setVariantPrices] = useState(() => Object.fromEntries(addOnOptions.map(option => {
    const legacyPrice = product?.sweetenerPrices?.[option];
    const addOn = product?.sweetenerAddOns?.[option] ??
      (product && !product.sweetenerAddOns && (option !== "jaggery" || product.sweetenerPrices?.standard !== undefined) && legacyPrice !== undefined
        ? (Math.round(legacyPrice * 100) - Math.round(product.price * 100)) / 100 : undefined);
    return [option, String(addOn ?? "")];
  })) as Record<typeof addOnOptions[number], string>);
  const [food, setFood] = useState<{ shared: FoodDetails; variants: VariantFoodDetails }>({
    shared: product?.foodDetails ?? {}, variants: product?.variantDetails ?? {},
  });
  const fileInput = useRef<HTMLInputElement>(null);
  const uploaded = useRef<{ file: File; url: string }>();
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState("");
  const [imageError, setImageError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!file) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const change = (key: keyof typeof values, value: string | boolean) => setValues(current => ({ ...current, [key]: value }));

  function chooseImage(event: ChangeEvent<HTMLInputElement>) {
    const picked = event.target.files?.[0];
    event.target.value = "";
    if (!picked) return;
    if (!imageExtensions.test(picked.name)) {
      setImageError("Choose a JPG, PNG, or WebP image.");
      return;
    }
    if (picked.size === 0 || picked.size > maxImageSize) {
      setImageError(picked.size === 0 ? "This image is empty. Choose another photo." : "Choose an image up to 10 MB.");
      return;
    }
    setImageError("");
    setFile(picked);
  }

  function clearImage() {
    setFile(undefined);
    setImageError("");
    uploaded.current = undefined;
  }

  async function submit(event: FormEvent) {
    event.preventDefault(); setError("");
    const price = Number(values.price);
    if (!values.name.trim() || !Number.isFinite(price) || price <= 0) { setError("Enter a product name and a price greater than zero."); return; }
    if (!file && !values.imageUrl.trim()) { setError("Add an image URL or choose an image file."); return; }
    const invoiceTax = hsn.trim() || gstRate ? { hsn: hsn.trim(), gstRate: Number(gstRate) } : null;
    if (invoiceTax && (!/^(?:\d{4}|\d{6}|\d{8})$/.test(invoiceTax.hsn) || !gstRate ||
      !Number.isFinite(invoiceTax.gstRate) || invoiceTax.gstRate < 0 || invoiceTax.gstRate > 100)) {
      setError("Enter a 4-, 6-, or 8-digit HSN/SAC code and the applicable GST rate.");
      return;
    }
    let weight = savedLabel;
    if (isLaddu && !pieceCount) { setError("Enter the number of laddus per box."); return; }
    if (isLaddu || editedQuantity) {
      weight = "";
      if (quantity.type) {
        const amount = Number(quantity.value);
        if (quantity.type === "box" ? !Number.isSafeInteger(amount) || amount < 1 : !Number.isFinite(amount) || amount <= 0) {
          setError(quantity.type === "box" ? "Enter a positive whole number for the box." : "Enter a weight greater than zero in kilograms.");
          return;
        }
        weight = quantity.type === "box" ? `Box of ${amount}` : `${amount}kg`;
      }
    }
    const sweetenerAddOns: SweetenerPrices = {};
    if (values.category === "laddu") {
      for (const option of addOnOptions) {
        if (!variantPrices[option]) continue;
        const optionPrice = Number(variantPrices[option]);
        if (!Number.isFinite(optionPrice) || price + optionPrice <= 0) {
          setError(`Enter a valid add-on amount for ${SWEETENERS[option]}.`);
          return;
        }
        sweetenerAddOns[option] = optionPrice;
      }
    }
    const packSizes = packs.map(pack => ({ ...pack, label: pack.label.trim(), price: Number(pack.price) }));
    if (isLaddu && packSizes.some(pack => !boxPieceCount(pack.label))) {
      setError("Enter a whole-number laddu count for every box size.");
      return;
    }
    const labels = [weight || "Standard size", ...packSizes.map(pack => pack.label)].map(label =>
      isLaddu ? String(boxPieceCount(label)) : label.toLowerCase().replace(/\s/g, "")
    );
    if (labels.length !== new Set(labels).size) { setError("Each size needs a different label."); return; }
    if (packSizes.some(pack => !pack.label || !Number.isFinite(pack.price) || pack.price <= 0 ||
      Object.values(sweetenerAddOns).some(addOn => pack.price + addOn <= 0))) {
      setError("Enter a label and a positive price for every size, including any sweetener discounts.");
      return;
    }
    setSaving(true);
    try {
      let imageUrl = values.imageUrl.trim();
      if (file) {
        if (uploaded.current?.file !== file) {
          setUploading(true);
          try {
            uploaded.current = { file, url: (await uploadProductImage(file)).imageUrl };
          } finally {
            setUploading(false);
          }
        }
        imageUrl = uploaded.current.url;
      }
      const sweetenerPrices: SweetenerPrices = Object.fromEntries(Object.entries(sweetenerAddOns)
        .map(([option, amount]) => [option, (Math.round(price * 100) + Math.round(amount * 100)) / 100]));
      if (sweetenerAddOns.jaggery !== undefined) sweetenerPrices.standard = price;
      await onSave({ ...values, name: values.name.trim(), description: values.description.trim(), weight, packSizes, invoiceTax, imageUrl, price, sweetenerAddOns, sweetenerPrices, foodDetails: food.shared, variantDetails: values.category === "laddu" ? food.variants : {} });
      onClose();
    } catch (reason) { setError(errorMessage(reason, "Could not save this product. Please try again.")); }
    finally { setSaving(false); }
  }
  return <Dialog open onOpenChange={open => { if (!open && !saving) onClose(); }}>
    <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto rounded-2xl">
      <DialogHeader><DialogTitle>{product ? "Edit product" : "Add product"}</DialogTitle><DialogDescription>Set the details customers see in your store.</DialogDescription></DialogHeader>
      <form onSubmit={submit} aria-busy={saving}>
        <fieldset disabled={saving} className="space-y-4">
          <Box><Label htmlFor="product-name">Product name</Label><Input id="product-name" className="mt-1 h-11" value={values.name} onChange={e => change("name", e.target.value)} required maxLength={150} placeholder="e.g. Besan Laddu" /></Box>
          <Box sx={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "1rem" }}>
            <Box><Label htmlFor="product-price">{isLaddu ? "Price per box (₹)" : "Base price (₹)"}</Label><Input id="product-price" className="mt-1 h-11" type="number" min="0.01" step="0.01" value={values.price} onChange={e => change("price", e.target.value)} required /></Box>
            <Box><Label htmlFor="product-category">Category</Label><select id="product-category" className={`mt-1 ${adminSelect}`} value={values.category} onChange={e => change("category", e.target.value)}><option value="laddu">Laddus</option><option value="pickle">Pickles</option><option value="gift">Gift boxes</option></select></Box>
          </Box>
          <fieldset className="space-y-2 rounded-lg border p-3">
            <legend className="px-1 text-sm font-semibold">Invoice tax details</legend>
            <p className="text-xs text-muted-foreground">GST is added at checkout. {isLaddu ? "Laddus use HSN 21069099 and 5% GST when both fields are blank." : "Set the applicable HSN/SAC and GST rate for this product."}</p>
            <Box sx={{
              display: "grid",
              gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
              alignItems: "flex-end",
              gap: "0.75rem",
            }}>
              <Box sx={{ minWidth: "0px" }}><Label htmlFor="product-hsn">HSN/SAC code</Label><Input id="product-hsn" className="mt-1 h-11" inputMode="numeric" maxLength={8}
                value={hsn} onChange={event => setHSN(event.target.value)} /></Box>
              <Box sx={{ minWidth: "0px" }}><Label htmlFor="product-gst-rate">GST rate (%)</Label><Input id="product-gst-rate" className="mt-1 h-11" type="number" min="0" max="100" step="0.01"
                value={gstRate} onChange={event => setGSTRate(event.target.value)} /></Box>
            </Box>
          </fieldset>
          {values.category === "laddu" && <fieldset className="rounded-lg border p-3">
            <legend className="px-1 text-sm font-semibold">Optional sweetener add-ons</legend>
            <p className="mb-3 text-xs text-muted-foreground">Enter the amount added to the base price. Leave jaggery blank to include it in the base price. Leave other options blank to hide them.</p>
            <Box sx={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "0.75rem" }}>
              {addOnOptions.map(option => <Box key={option}>
                <Label htmlFor={`price-${option}`}>{SWEETENERS[option]} add-on (₹)</Label>
                <Input id={`price-${option}`} type="number" step="0.01" className="mt-1 h-11"
                  value={variantPrices[option]} onChange={event => setVariantPrices(current => ({ ...current, [option]: event.target.value }))} />
              </Box>)}
            </Box>
          </fieldset>}
          <fieldset className="rounded-lg border px-3 pb-2">
            <legend className="px-1 text-sm font-semibold">Home collections</legend>
            <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" className="h-4 w-4 accent-orange-700" checked={values.bestSeller} onChange={event => change("bestSeller", event.target.checked)} />Best Sellers</label>
            <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" className="h-4 w-4 accent-orange-700" checked={values.newArrival} onChange={event => change("newArrival", event.target.checked)} />New Arrivals</label>
          </fieldset>
          <Box sx={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", alignItems: "flex-end", gap: "1rem" }}>
            <Box>
              <Label htmlFor="product-quantity-type">{isLaddu ? "Quantity type" : "Quantity type (optional)"}</Label>
              <select id="product-quantity-type" className={`mt-1 ${adminSelect}`} value={quantity.type}
                disabled={isLaddu}
                onChange={event => setEditedQuantity({ type: event.target.value as Quantity["type"], value: "" })}>
                {!isLaddu && <option value="">No quantity</option>}
                <option value="box">Box</option>
                {!isLaddu && <option value="weight">Weight</option>}
              </select>
            </Box>
            <Box>
              <Label htmlFor="product-quantity">{quantity.type === "box" ? "Items per box" : quantity.type === "weight" ? "Weight (kg)" : "Quantity"}</Label>
              <Input id="product-quantity" className="mt-1 h-11" type="number" value={quantity.value}
                min={quantity.type === "box" ? 1 : 0} step={quantity.type === "box" ? 1 : "any"}
                disabled={!quantity.type} required={!!quantity.type}
                placeholder={quantity.type === "box" ? "e.g. 9" : quantity.type === "weight" ? "e.g. 0.5" : undefined}
                onChange={event => setEditedQuantity({ type: quantity.type, value: event.target.value })} />
            </Box>
            {isLaddu && pieceCount && Number.isFinite(basePrice) && basePrice > 0 && <p className="col-span-2 text-sm text-muted-foreground">{ladduPiecePriceLabel({ count: pieceCount, price: basePrice })}</p>}
            {!isLaddu && !editedQuantity && savedLabel && !quantity.type && <p className="col-span-2 text-sm text-muted-foreground">
              Current quantity label: {savedLabel}{" "}
              <button type="button" className="underline" onClick={() => setEditedQuantity({ type: "", value: "" })}>Clear label</button>
            </p>}
          </Box>
          <fieldset className="space-y-3 rounded-lg border p-3">
            <legend className="px-1 text-sm font-semibold">Additional sizes (optional)</legend>
            <p className="text-xs text-muted-foreground">Set a price for each additional size. Sweetener add-ons apply to every size.</p>
            {packs.map((pack, index) => <Box sx={{
              display: "grid",
              gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
              alignItems: "flex-end",
              gap: "0.5rem",
              borderRadius: "var(--radius)",
              borderWidth: "1px",
              padding: "0.5rem",
            }} key={pack.id}>
              <label className="min-w-0 text-sm">{isLaddu ? "Items per box" : "Size label"}<Input className="mt-1 h-11" required maxLength={36}
                type={isLaddu ? "number" : "text"} min={isLaddu ? 1 : undefined} step={isLaddu ? 1 : undefined}
                value={isLaddu ? pack.label.replace(/^box of\s+/i, "") : pack.label} placeholder={isLaddu ? "e.g. 16" : "e.g. 1kg or Box of 16"}
                onChange={event => {
                  const value = event.target.value;
                  setPacks(current => current.map(item => item.id === pack.id ? { ...item, label: isLaddu && value ? `Box of ${value}` : value } : item));
                }} /></label>
              <label className="min-w-0 text-sm">{isLaddu ? "Price per box (₹)" : "Price (₹)"}<Input className="mt-1 h-11" type="number" required min="0.01" step="0.01" value={pack.price}
                onChange={event => setPacks(current => current.map(item => item.id === pack.id ? { ...item, price: event.target.value } : item))} /></label>
              <Button type="button" variant="ghost" className="col-span-2 justify-self-start" aria-label={`Remove size ${index + 1}`}
                onClick={() => setPacks(current => current.filter(item => item.id !== pack.id))}>Remove size</Button>
            </Box>)}
            <Button type="button" variant="outline" disabled={packs.length >= 20}
              onClick={() => setPacks(current => [...current, { id: crypto.randomUUID(), label: "", price: "" }])}>Add size</Button>
          </fieldset>
          <Box><Label htmlFor="product-description">Description</Label><Textarea id="product-description" className="mt-1 min-h-24" value={values.description} onChange={e => change("description", e.target.value)} required /></Box>
          <FoodDetailsEditor hasVariants={values.category === "laddu"} shared={food.shared} variants={food.variants}
            onChange={(shared, variants) => setFood({ shared, variants })} />
          <Box sx={{
            "& > :not([hidden]) ~ :not([hidden])": {
              marginTop: "0.75rem",
              marginBottom: "0px",
            },
            borderRadius: "0.75rem",
            borderWidth: "1px",
            padding: "1rem",
          }}>
            <h3 className="text-sm font-semibold">Product image</h3>
            {(file ? preview : values.imageUrl) && <Image src={file ? preview : values.imageUrl} alt="Product image preview" width={96} height={96} className="h-24 w-24 rounded-xl border object-cover" />}
            <input ref={fileInput} id="product-image-file" type="file" hidden
              accept="image/jpeg,image/png,image/webp" onChange={chooseImage} />
            <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0.5rem" }}>
              <Button type="button" variant="outline" className="h-11 rounded-xl shadow-none" onClick={() => fileInput.current?.click()}>
                <ImagePlus aria-hidden="true" />{file ? "Choose another photo" : "Choose from device"}
              </Button>
              {file && <Button type="button" variant="ghost" className="h-11 rounded-xl" onClick={clearImage}>Remove selection</Button>}
            </Box>
            <p className="break-all text-xs text-muted-foreground">{file ? file.name : "JPG, PNG or WebP, up to 10 MB."}</p>
            {imageError && <p role="alert" className="text-sm text-destructive">{imageError}</p>}
            {!file && <Box>
              <Label htmlFor="product-image-url">Or enter an image URL</Label>
              <Input id="product-image-url" className="mt-1 h-11" value={values.imageUrl} onChange={e => change("imageUrl", e.target.value)} placeholder="https://… or /images/…" />
            </Box>}
          </Box>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm"><input type="checkbox" checked={values.available} onChange={e => change("available", e.target.checked)} className="h-4 w-4 accent-orange-700" />Available for customers to order</label>
          {error && <p role="alert" className="rounded-lg bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
          <Box sx={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem", borderTopWidth: "1px", paddingTop: "1rem" }}><Button type="button" variant="outline" className="h-11" onClick={onClose}>Cancel</Button><Button type="submit" className={adminAction}>{saving && <Loader2 className="animate-spin" />}{uploading ? "Uploading photo…" : saving ? "Saving…" : product ? "Save product" : "Add product"}</Button></Box>
        </fieldset>
      </form>
    </DialogContent>
  </Dialog>;
}
