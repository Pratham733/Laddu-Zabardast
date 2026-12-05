import { apiClient } from "./apiClient";
import type { CartLineInput } from "@/packets/cart";

export interface DeliveryZone {
  prefix: string;
  label: string;
  minDays: number;
  maxDays: number;
  fee: number;
}

export interface StoreOffer {
  id: string;
  title: string;
  minimum: number;
  type: "free_delivery" | "order_discount";
  amount: number;
  active: boolean;
}

export interface DeliveryQuote {
  zone: string | null;
  minDays: number | null;
  maxDays: number | null;
  serviceable: boolean;
  deliveryFee: number;
  orderDiscount: number;
  offerTitle: string | null;
  offers: Pick<StoreOffer, "title" | "minimum" | "type" | "amount">[];
}

export interface CheckoutQuote extends DeliveryQuote {
  subtotal: number;
  gstPaise: number;
  igstPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  totalPaise: number;
  lineTotalsPaise: number[];
}

export const pinPattern = /^[1-9][0-9]{5}$/;

export function getDeliveryQuote(pin: string, subtotal: number, signal?: AbortSignal) {
  return apiClient<DeliveryQuote>("/delivery/quote", { params: { pin, subtotal }, signal });
}

export function getCheckoutQuote(pin: string, state: string, items: CartLineInput[], signal?: AbortSignal) {
  return apiClient<CheckoutQuote>("/checkout/quote", {
    method: "POST",
    body: JSON.stringify({ pin, state, items }),
    signal,
  });
}

export function getStoreRules<T>(section: "delivery" | "offers") {
  return apiClient<{ rules: T[]; revision: number }>(`/admin/${section}`);
}

export function saveStoreRules<T>(section: "delivery" | "offers", rules: T[], revision: number) {
  return apiClient<{ rules: T[]; revision: number }>(`/admin/${section}`, { method: "PUT", body: JSON.stringify({ rules, revision }) });
}
