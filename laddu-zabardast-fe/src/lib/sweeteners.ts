import type { CartItem } from "@/models/cart";
import { SWEETENERS, type PackSize, type Product, type Sweetener } from "@/models/product";

export function sweetenerOptions(product: Product) {
  if (product.category !== "laddu") return [];
  const base = product.sweetenerPrices?.standard ?? product.sweetenerPrices?.jaggery ?? product.price;
  return (Object.keys(SWEETENERS) as Sweetener[]).flatMap(value => {
    const price = product.sweetenerPrices?.[value] ?? (value === "jaggery" ? base : undefined);
    if (price === undefined) return [];
    const addOn = (Math.round(price * 100) - Math.round(base * 100)) / 100;
    return [{ value, label: SWEETENERS[value], price, addOn }];
  });
}

export function priceProductLine(product: Product & { id: string; productId?: string; packId?: string }, quantity: number, choice?: Sweetener, pack?: PackSize): CartItem {
  const options = sweetenerOptions(product);
  const option = options.find(entry => entry.value === choice) ?? options[0];
  const productId = product.productId ?? product.id;
  const packId = pack?.id ?? product.packId;
  const baseId = packId ? `${productId}:pack:${packId}` : productId;
  const packPrice = (addOn: number) => (Math.round((pack?.price ?? product.price) * 100) + Math.round(addOn * 100)) / 100;
  return {
    ...product,
    id: option && option.value !== "jaggery" ? `${baseId}:${option.value}` : baseId,
    productId,
    packId,
    name: pack ? `${product.name} (${pack.label})` : product.name,
    quantity,
    price: pack ? packPrice(option?.addOn ?? 0) : option?.price ?? product.price,
    sweetener: option?.value,
    sweetenerPrices: option ? Object.fromEntries(options.map(({ value, price, addOn }) => [value, pack ? packPrice(addOn) : price])) : undefined,
    sweetenerUnavailable: false,
  };
}

export const sweetenerLabel = (value?: Sweetener) => value ? SWEETENERS[value] : undefined;
