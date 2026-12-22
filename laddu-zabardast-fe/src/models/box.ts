import type { LadduBoxSize } from "@/lib/laddu-box-pricing";
import type { Sweetener } from "./product";
export { LADDU_BOX_SIZES, type LadduBoxSize } from "@/lib/laddu-box-pricing";

export interface LadduBox {
  size: LadduBoxSize;
  sweetener?: Sweetener;
  items: {
    productId: string;
    quantity: number;
    name?: string;
  }[];
}
