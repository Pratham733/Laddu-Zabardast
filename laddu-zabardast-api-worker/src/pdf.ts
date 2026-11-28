import { WASI } from "@bjorn3/browser_wasi_shim";
import module from "../generated/invoice.wasm";
import type { Env } from "./common";
import type { Order } from "./shopping";

interface Renderer {
  memory: WebAssembly.Memory;
  _initialize: () => void;
  allocate: (bytes: number) => number;
  render: () => number;
  result: () => number;
}

export function renderInvoice(
  order: Order,
  number: string,
  issuedAt: string,
  env: Partial<Env>
): Uint8Array<ArrayBuffer> {
  const seller = {
    name: env.INVOICE_SELLER_NAME,
    address: env.INVOICE_SELLER_ADDRESS,
    bankDetails: env.INVOICE_BANK_DETAILS,
    email: env.STORE_CONTACT_EMAIL,
    phones: env.STORE_CONTACT_PHONES?.split(",")
      .map((p) => p.trim())
      .filter(Boolean),
  };
  const labels: Record<string, string> = {
    jaggery: "Jaggery",
    sugarfree: "Sugar-free",
    honey: "Honey",
  };
  const document = {
    ...order,
    seller,
    items: order.items.map((item) => ({
      ...item,
      sweetenerLabel: labels[item.sweetener || ""],
    })),
  };
  const input = new TextEncoder().encode(
    JSON.stringify({ document, metadata: { number, issuedAt } })
  );
  const wasi = new WASI([], [], []);
  const instance = new WebAssembly.Instance(module, {
    wasi_snapshot_preview1: wasi.wasiImport,
  });
  const exports = instance.exports as unknown as Renderer;
  wasi.initialize({ exports });
  const offset = exports.allocate(input.byteLength);
  if (!offset) throw new Error("Invoice input exceeds renderer capacity");
  new Uint8Array(exports.memory.buffer, offset, input.length).set(input);
  const length = exports.render();
  if (!length) throw new Error("Invoice rendering failed");
  return new Uint8Array(
    exports.memory.buffer,
    exports.result(),
    length
  ).slice();
}
