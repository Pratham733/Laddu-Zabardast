import type { LadduBox } from './box';
import type { Product, Sweetener } from './product';

export interface CartItem extends Product {
  id: string; // force id to be required
  productId?: string;
  packId?: string;
  packUnavailable?: boolean;
  sweetener?: Sweetener;
  sweetenerUnavailable?: boolean;
  quantity: number;
  box?: LadduBox;
  boxBasePrice?: number;
}
