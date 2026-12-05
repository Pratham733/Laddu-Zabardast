export const LADDU_BOX_SIZES = [9, 16] as const;
export const LADDU_BOX_VARIETY_LIMIT = { 9: 3, 16: 4 } as const;
export type LadduBoxSize = (typeof LADDU_BOX_SIZES)[number];

type BoxPack = { count: number; price: number };
type LadduProduct = {
  category: string;
  price: number;
  weight?: string;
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

export function ladduPiecePriceLabel(pack: BoxPack): string {
  const approximate = Math.round(pack.price * 100) % pack.count !== 0;
  return `${approximate ? "≈ " : ""}₹${(ladduPiecesInPaise(pack, 1) / 100).toFixed(2)} per laddu`;
}
