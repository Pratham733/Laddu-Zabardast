import { RequestError, type Env } from "./common";

export interface InvoiceTax {
  hsn: string;
  gstRate: number;
}

export function readInvoiceTax(value: unknown): InvoiceTax | undefined {
  if (value === null || value === undefined) return undefined;
  if (typeof value !== "object" || Array.isArray(value)) throw new RequestError("Invalid invoice tax details");
  const { hsn, gstRate } = value as Record<string, unknown>;
  if (typeof hsn !== "string" || !/^(?:[0-9]{4}|[0-9]{6}|[0-9]{8})$/.test(hsn.trim())) {
    throw new RequestError("Enter a 4-, 6-, or 8-digit HSN/SAC code");
  }
  if (typeof gstRate !== "number" || !Number.isFinite(gstRate) || gstRate < 0 || gstRate > 100 ||
    Math.abs(gstRate * 100 - Math.round(gstRate * 100)) > 0.00001) {
    throw new RequestError("Enter a GST rate between 0% and 100% with up to two decimal places");
  }
  return { hsn: hsn.trim(), gstRate };
}

export function customBoxInvoiceTax(env: Env): InvoiceTax | undefined {
  const hsn = env.CUSTOM_BOX_HSN?.trim();
  const rate = env.CUSTOM_BOX_GST_RATE?.trim();
  if (!hsn && !rate) return undefined;
  try {
    return readInvoiceTax({ hsn, gstRate: rate ? Number(rate) : undefined });
  } catch (error) {
    console.warn("Custom box invoice tax settings are incomplete or invalid");
    return undefined;
  }
}
