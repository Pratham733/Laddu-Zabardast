import { RequestError } from "./common";

export function orderItemRecord(val: unknown): Record<string, unknown> {
  if (!val || typeof val !== "object" || Array.isArray(val))
    throw new RequestError("invalid item");
  return val as Record<string, unknown>;
}

export function orderItemQuantity(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0)
    throw new RequestError("invalid quantity");
  return value;
}
