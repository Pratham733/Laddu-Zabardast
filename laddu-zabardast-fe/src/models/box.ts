import type { LadduBoxSize } from "@/lib/laddu-box-pricing";
export { LADDU_BOX_SIZES, type LadduBoxSize } from "@/lib/laddu-box-pricing";

export interface LadduBox {
  size: LadduBoxSize;
  items: {
    productId: string;
    quantity: number;
    name?: string;
  }[];
}
