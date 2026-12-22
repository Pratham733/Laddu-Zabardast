import { SWEETENERS, type Sweetener, type SweetenerPrices } from "../models/product";

export const LADDU_BOX_SIZES = [9, 16] as const;
export const LADDU_BOX_VARIETIES = { 9: 3, 16: 4 } as const;
export const BOX_SWEETENERS = Object.keys(SWEETENERS) as Sweetener[];
export type LadduBoxSize = (typeof LADDU_BOX_SIZES)[number];

type BoxPack = { count: number; price: number };
type LadduProduct = {
  category: string;
  price: number;
  weight?: string;
  sweetenerPrices?: SweetenerPrices;
  packSizes?: { label: string; price: number }[];
};

export function boxPieceCount(label?: string): number | undefined {
  const count = Number(/^box of\s+(\d+)$/i.exec(label?.trim() ?? "")?.[1]);
  if (Number.isSafeInteger(count) && count > 0) return count;
}

export function getLadduBoxPack(product: LadduProduct, preferredCount?: LadduBoxSize): BoxPack | undefined {
  if (product.category !== "laddu") return;
  let smallest: BoxPack | undefined;
  for (const { label, price } of [{ label: product.weight, price: product.price }, ...(product.packSizes ?? [])]) {
    const count = boxPieceCount(label);
    if (!count || !Number.isFinite(price) || price <= 0) continue;
    if (count === preferredCount) return { count, price };
    if (!smallest || count < smallest.count) smallest = { count, price };
  }
  return smallest;
}

// Keep the full per-piece rate until rounding the selected quantity to paise.
export function ladduPiecesInPaise(pack: BoxPack, quantity: number): number {
  return Math.round(Math.round(pack.price * 100) * quantity / pack.count);
}

export function boxSweetenerPack(product: LadduProduct, pack: BoxPack, sweetener: Sweetener): BoxPack | undefined {
  const base = product.sweetenerPrices?.standard ?? product.sweetenerPrices?.jaggery ?? product.price;
  const baseChoice = product.sweetenerPrices?.standard === undefined ? "jaggery" : "standard";
  const variant = product.sweetenerPrices?.[sweetener] ?? (sweetener === baseChoice ? base : undefined);
  if (variant === undefined || !Number.isFinite(variant)) return;
  const paise = Math.round(pack.price * 100) + Math.round(variant * 100) - Math.round(base * 100);
  if (paise > 0) return { count: pack.count, price: paise / 100 };
}

export function boxSweetenerTotals(contents: { product: LadduProduct; pack: BoxPack; quantity: number }[]) {
  const basePrice = contents.reduce((sum, { pack, quantity }) => sum + ladduPiecesInPaise(pack, quantity), 0) / 100;
  const prices: SweetenerPrices = {};
  if (!contents.length) return { basePrice, prices };
  for (const sweetener of BOX_SWEETENERS) {
    let paise = 0;
    for (const { product, pack, quantity } of contents) {
      const option = boxSweetenerPack(product, pack, sweetener);
      if (!option) {
        paise = 0;
        break;
      }
      paise += ladduPiecesInPaise(option, quantity);
    }
    if (paise > 0) prices[sweetener] = paise / 100;
  }
  return { basePrice, prices };
}

export function ladduPiecePriceLabel(pack: BoxPack): string {
  const approximate = Math.round(pack.price * 100) % pack.count !== 0;
  return `${approximate ? "≈ " : ""}₹${(ladduPiecesInPaise(pack, 1) / 100).toFixed(2)} per laddu`;
}
