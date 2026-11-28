export interface Env {
  INVOICE_SELLER_NAME?: string;
  INVOICE_SELLER_ADDRESS?: string;
  INVOICE_BANK_DETAILS?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_CALLBACK_URL?: string;
  GOOGLE_WEB_ORIGIN?: string;
  R2_PUBLIC_BASE_URL?: string;
  DB: D1Database;
  IMAGES: R2Bucket;
  INVOICES: R2Bucket;
  CORS_ORIGINS: string;
  STORE_CONTACT_EMAIL: string;
  STORE_CONTACT_PHONES: string;
  PASSWORD_RESET_WEB_ORIGIN?: string;
  RESEND_API_KEY?: string;
  ORDER_EMAIL_FROM?: string;
  ORDER_EMAIL_REPLY_TO?: string;
  ORDER_EMAIL_ADMIN?: string;
}

export class RequestError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

export async function payload(
  request: Request
): Promise<Record<string, unknown>> {
  try {
    const body: unknown = await request.json();
    if (body && typeof body === "object" && !Array.isArray(body))
      return body as Record<string, unknown>;
  } catch {
    /* Match the Go API's invalid-body response. */
  }
  throw new RequestError("Invalid request body");
}

export function str(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export async function digest(value: string): Promise<string> {
  const bytes = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))
  );
  return hex(bytes);
}

export function secret(): string {
  return hex(crypto.getRandomValues(new Uint8Array(32)));
}

export async function sendEmail(
  env: Env,
  id: string,
  to: string,
  subject: string,
  text: string,
  attachments?: { filename: string; content: string }[]
): Promise<void> {
  if (!env.RESEND_API_KEY || !env.ORDER_EMAIL_FROM)
    throw new Error("Mail is not configured");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + env.RESEND_API_KEY,
      "Content-Type": "application/json",
      "Idempotency-Key": id,
    },
    body: JSON.stringify({
      from: env.ORDER_EMAIL_FROM,
      to: [to],
      subject,
      text,
      reply_to: env.ORDER_EMAIL_REPLY_TO,
      attachments,
    }),
  });
  if (!response.ok || !(await response.json<{ id?: string }>()).id)
    throw new Error("Email submission failed: HTTP " + response.status);
}

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    ""
  );
}
