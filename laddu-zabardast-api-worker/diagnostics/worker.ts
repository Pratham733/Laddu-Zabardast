import bcrypt from "bcryptjs";
import jpeg from "jpeg-js";
import { zipSync } from "fflate";
import { renderInvoice } from "../src/pdf";

const samplePassword = "worker-fixture-2026";
const fixtureHash =
  "$2b$10$WOmPkQJhWfxfI6ZKnTpI9epaVXbAHMoTQoXn6b5cRdfQX19yT5VZi";

function sampleInvoice() {
  const date = "2026-11-28T08:00:00Z";
  return renderInvoice(
    {
      id: "sample",
      _id: "sample",
      userId: "sample",
      email: "buyer@example.com",
      items: [{ id: "laddu", name: "Assorted laddu", price: 500, quantity: 2 }],
      totalAmount: 1000,
      shippingDetails: { name: "Sample Buyer", city: "Delhi" },
      status: "pending",
      orderStatus: "pending",
      paymentStatus: "pending",
      paymentMethod: "cod",
      createdAt: date,
      date,
      instructions: "",
    },
    "20261128000001",
    date,
    { STORE_CONTACT_EMAIL: "store@example.com" }
  );
}

function resizePhoto(input: Uint8Array): Uint8Array {
  const photo = jpeg.decode(input, {
    useTArray: true,
    maxResolutionInMP: 24,
    maxMemoryUsageInMB: 120,
  });
  const scale = Math.min(1, 1600 / Math.max(photo.width, photo.height));
  const width = Math.max(1, Math.round(photo.width * scale));
  const height = Math.max(1, Math.round(photo.height * scale));
  const output = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const source =
        (Math.floor(y / scale) * photo.width + Math.floor(x / scale)) * 4;
      output.set(photo.data.subarray(source, source + 4), (y * width + x) * 4);
    }
  }
  return jpeg.encode({ width, height, data: output }, 82).data;
}

export default {
  async fetch(request, env) {
    if (
      !env.DIAGNOSTIC_TOKEN ||
      request.headers.get("Authorization") !== "Bearer " + env.DIAGNOSTIC_TOKEN
    )
      return new Response(null, { status: 404 });
    if (request.method !== "POST") return new Response(null, { status: 405 });
    const path = new URL(request.url).pathname;
    if (path === "/password/verify")
      return Response.json({
        verified: bcrypt.compareSync(samplePassword, fixtureHash),
      });
    if (path === "/password/create")
      return Response.json({
        cost: bcrypt.getRounds(bcrypt.hashSync(samplePassword, 10)),
      });
    if (path === "/invoice")
      return new Response(new Uint8Array(await sampleInvoice()), {
        headers: { "Content-Type": "application/pdf" },
      });
    if (path !== "/export" && path !== "/photo")
      return new Response(null, { status: 404 });
    const length = Number(request.headers.get("Content-Length"));
    if (length < 1 || length > 10 * 1024 * 1024)
      return new Response(null, { status: 413 });
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (path === "/export") {
      const files: Record<string, Uint8Array> = {};
      for (let serial = 1; serial <= 30; serial++) {
        files["20261128" + String(serial).padStart(6, "0") + ".pdf"] = bytes;
      }
      return Response.json({
        archiveBytes: zipSync(files, { level: 0 }).length,
      });
    }
    return Response.json({ jpegBytes: resizePhoto(bytes).length });
  },
} satisfies ExportedHandler<{ DIAGNOSTIC_TOKEN: string }>;
