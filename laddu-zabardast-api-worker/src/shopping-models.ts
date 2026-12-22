import type { InvoiceTax } from "./invoice-tax";
import type { Sweetener } from "../../laddu-zabardast-fe/src/models/product";

export interface Product {
  id: string;
  name: string;
  price: number;
  category: string;
  imageUrl: string;
  description: string;
  available: boolean;
  weight?: string;
  sweetenerPrices?: Record<string, number>;
  sweetenerAddOns?: Record<string, number>;
  packSizes?: { id: string; label: string; price: number }[];
  invoiceTax?: InvoiceTax;
}
export type BoxItem = { productId: string; quantity: number; name: string };
export interface Line {
  id: string;
  quantity: number;
  price: number;
  name: string;
  productId?: string;
  invoiceTax?: InvoiceTax;
  packId?: string;
  boxSize?: number;
  packUnavailable?: boolean;
  imageUrl?: string;
  description?: string;
  category?: string;
  sweetener?: string;
  sweetenerPrices?: Record<string, number>;
  sweetenerAddOns?: Record<string, number>;
  sweetenerUnavailable?: boolean;
  boxBasePrice?: number;
  box?: { size: number; items: BoxItem[]; sweetener?: Sweetener };
}

export interface Order {
  id: string;
  _id: string;
  userId: string;
  email: string;
  items: Line[];
  totalAmount: number;
  taxExclusive?: boolean;
  gstAmount?: number;
  subtotal?: number;
  deliveryFee?: number;
  orderDiscount?: number;
  deliveryZone?: string | null;
  deliveryMinDays?: number | null;
  deliveryMaxDays?: number | null;
  offerTitle?: string | null;
  paymentMethod: string;
  paymentStatus: string;
  status: string;
  orderStatus: string;
  createdAt: string;
  date: string;
  instructions: string;
  shippingDetails: Record<string, string>;
}
