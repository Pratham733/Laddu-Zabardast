import { apiClient } from "./apiClient";

export interface InvoiceHistoryRow {
  orderId: string;
  number: string;
  issuedAt: string;
  customerName: string;
  totalAmount: number;
}

export function getInvoiceHistory(month: string, signal?: AbortSignal) {
  return apiClient<{ month: string; invoices: InvoiceHistoryRow[] }>("/admin/invoices", {
    params: { month },
    signal,
  });
}

function requestArchive(month: string, selection: { all: true } | { orderIds: string[] }) {
  return apiClient<Response>("/admin/invoices/export", {
    method: "POST",
    body: JSON.stringify({ month, ...selection }),
    responseType: "download",
  });
}

// Keep each export within the Worker subrequest budget, including first-time PDF archival.
export async function exportInvoices(month: string, ids: string[]): Promise<Response> {
  const batchSize = 8;
  if (ids.length <= batchSize) return requestArchive(month, {orderIds: ids});
  const { unzipSync, zipSync } = await import("fflate");
  const files: Record<string, Uint8Array> = {};
  for (let start = 0; start < ids.length; start += batchSize) {
    const batch = ids.slice(start, start + batchSize);
    const response = await requestArchive(month, {orderIds: batch});
    const parts = unzipSync(new Uint8Array(await response.arrayBuffer()));
    if (Object.keys(parts).length !== batch.length) throw new Error("The invoice selection changed. Refresh the list and try again.");
    Object.assign(files, parts);
  }
  return new Response(new Uint8Array(zipSync(files, {level: 0})), {
    headers: {"Content-Type": "application/zip", "Content-Disposition": 'attachment; filename="invoices-' + month + '.zip"'}
  });
}
