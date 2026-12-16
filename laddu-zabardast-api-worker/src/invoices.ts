import { Zip, ZipPassThrough } from "fflate";
import { currentUser } from "./accounts";
import { Env, payload, RequestError, sendEmail, str } from "./common";
import { renderInvoice } from "./pdf";
import type { Order } from "./shopping-models";

interface Invoice {
  order_id: string;
  user_id: string;
  day: string;
  serial: number;
  issued_at: string;
  customer: string;
  total_paise: number;
  snapshot: string;
}
const numberOf = (invoice: Invoice) =>
  invoice.day + String(invoice.serial).padStart(6, "0");
const filename = (invoice: Invoice) => "invoice-" + numberOf(invoice) + ".pdf";

async function archived(env: Env, invoice: Invoice) {
  const key = "invoices/" + numberOf(invoice) + ".pdf";
  const saved = await env.INVOICES.get(key);
  if (saved) return saved;
  const bytes = renderInvoice(
    JSON.parse(invoice.snapshot),
    numberOf(invoice),
    invoice.issued_at
  );
  await env.INVOICES.put(key, bytes, {
    onlyIf: { etagDoesNotMatch: "*" },
    httpMetadata: { contentType: "application/pdf" },
  });
  const stored = await env.INVOICES.get(key);
  if (!stored) throw new Error("Invoice archive unavailable");
  return stored;
}

function downloadHeaders(type: string, name: string) {
  return {
    "Content-Type": type,
    "Content-Disposition": 'attachment; filename="' + name + '"',
    "Cache-Control": "private, no-store",
    "Access-Control-Expose-Headers": "Content-Disposition",
  };
}

export async function invoiceRoute(req: Request, env: Env, path: string) {
  if (
    ![
      "/generate-invoice",
      "/admin/invoices",
      "/admin/invoices/export",
    ].includes(path)
  )
    return;
  const user = await currentUser(req, env);
  const query = new URL(req.url).searchParams;
  if (path === "/generate-invoice" && req.method === "GET") {
    const id = query.get("orderId") || "";
    const day = new Date(Date.now() + 19800000)
      .toISOString()
      .slice(0, 10)
      .replaceAll("-", "");
    // Older orders may predate invoice archiving. Allocate only on an authorized read.
    await env.DB.prepare(
      "INSERT INTO invoices(order_id,user_id,day,serial,issued_at,customer,total_paise,snapshot) SELECT id,user_id,?,(SELECT coalesce(max(serial),0)+1 FROM invoices WHERE day=?),strftime('%Y-%m-%dT%H:%M:%fZ','now'),json_extract(packet,'$.shippingDetails.name'),CAST(round(json_extract(packet,'$.totalAmount')*100) AS INTEGER),packet FROM orders WHERE id=? AND deleted_at IS NULL AND (user_id=? OR ?) AND NOT EXISTS(SELECT 1 FROM invoices WHERE order_id=?)"
    )
      .bind(day, day, id, user.id, user.role === "admin" ? 1 : 0, id)
      .run();
    const invoice = await env.DB.prepare(
      "SELECT * FROM invoices WHERE order_id=? AND (user_id=? OR ?)"
    )
      .bind(query.get("orderId") || "", user.id, user.role === "admin" ? 1 : 0)
      .first<Invoice>();
    if (!invoice) throw new RequestError("Invoice not found", 404);
    return new Response((await archived(env, invoice)).body, {
      headers: downloadHeaders("application/pdf", filename(invoice)),
    });
  }
  if (user.role !== "admin") throw new RequestError("access denied", 403);
  const exporting = path === "/admin/invoices/export";
  if (req.method !== (exporting ? "POST" : "GET"))
    throw new RequestError("method not allowed", 405);
  const body = exporting ? await payload(req) : {};
  const month = exporting
    ? str(body.month)
    : query.get("month") ||
      new Date(Date.now() + 19800000).toISOString().slice(0, 7);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))
    throw new RequestError("use an invoice month in YYYY-MM format");
  const prefix = month.replace("-", "");
  const fields = exporting
    ? "*"
    : "order_id,day,serial,issued_at,customer,total_paise";
  const sql = "SELECT " + fields + " FROM invoices WHERE day>=? AND day<=?";
  const select = Array.isArray(body.orderIds)
    ? [...new Set(body.orderIds.map(str))]
    : [];
  const wantsAll = body.all === true;
  const hasSelection = select.length > 0;
  if (exporting && wantsAll === hasSelection)
    throw new RequestError("select all or specific invoices");
  const statement = env.DB.prepare(
    sql +
      (select.length
        ? " AND order_id IN (SELECT value FROM json_each(?))"
        : "") +
      " ORDER BY day DESC,serial DESC"
  );
  const { results } = await statement
    .bind(
      prefix + "01",
      prefix + "31",
      ...(select.length ? [JSON.stringify(select)] : [])
    )
    .all<Invoice>();
  if (!exporting)
    return Response.json(
      {
        month,
        invoices: results.map((i) => ({
          orderId: i.order_id,
          number: numberOf(i),
          issuedAt: i.issued_at,
          customerName: i.customer,
          totalAmount: i.total_paise / 100,
        })),
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  if (!results.length || (select.length && results.length !== select.length))
    throw new RequestError("selected invoices unavailable", 404);
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const zip = new Zip((error, data, final) => {
        if (error) throw error;
        controller.enqueue(data);
        if (final) controller.close();
      });
      try {
        for (const invoice of results) {
          const entry = new ZipPassThrough(filename(invoice));
          zip.add(entry);
          const reader = (await archived(env, invoice)).body.getReader();
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            entry.push(value);
          }
          entry.push(new Uint8Array(), true);
        }
        zip.end();
      } catch (error) {
        controller.error(error);
      }
    },
  });
  return new Response(stream, {
    headers: downloadHeaders("application/zip", "invoices-" + month + ".zip"),
  });
}

interface Job {
  order_id: string;
  event: string;
  kind: string;
  recipient: string;
  attempts: number;
}
export async function flushMail(env: Env) {
  if (!env.ORDER_EMAIL_FROM || !env.RESEND_API_KEY) return;
  for (let count = 0; count < 5; count++) {
    const job = await env.DB.prepare(
      "UPDATE order_mail SET attempts=attempts+1,due=unixepoch()+300 WHERE rowid=(SELECT order_mail.rowid FROM order_mail JOIN orders ON orders.id=order_mail.order_id AND orders.deleted_at IS NULL WHERE sent_at IS NULL AND due<=unixepoch() AND attempts<12 ORDER BY due,order_mail.rowid LIMIT 1) RETURNING *"
    ).first<Job>();
    if (!job) return;
    const key = [job.order_id, job.event, job.kind] as const;
    try {
      const invoice = await env.DB.prepare(
        "SELECT * FROM invoices WHERE order_id=?"
      )
        .bind(job.order_id)
        .first<Invoice>();
      // Imported orders can predate invoice archiving.
      const snapshot = invoice?.snapshot ?? await env.DB.prepare(
        "SELECT packet FROM orders WHERE id=? AND deleted_at IS NULL"
      ).bind(job.order_id).first<string>("packet");
      if (!snapshot) throw new Error("Order unavailable");
      const order: Order = JSON.parse(snapshot);
      let attachments;
      if (job.event === "confirmed" && job.kind === "customer") {
        if (!invoice) throw new Error("Invoice unavailable");
        const data = new Uint8Array(
          await (await archived(env, invoice)).arrayBuffer()
        );
        let binary = "";
        for (let i = 0; i < data.length; i += 8192)
          binary += String.fromCharCode(...data.subarray(i, i + 8192));
        attachments = [{ filename: filename(invoice), content: btoa(binary) }];
      }
      const domain = env.ORDER_EMAIL_FROM.split("@").pop();
      const messageId =
        job.order_id +
        "." +
        job.kind +
        (job.event === "confirmed" ? "" : "." + job.event) +
        "@" +
        domain;
      const ship = order.shippingDetails;
      const body = ["Order " + order.id + " is " + job.event + "."];
      if (invoice) body.push("Invoice " + numberOf(invoice));
      if (job.kind === "admin")
        body.push(
          "Customer: " + ship.name,
          "Email: " + ship.email,
          "Phone: " + ship.phone,
          "Ship to: " +
            [
              ship.address || ship.street,
              ship.city,
              ship.state,
              ship.postalCode,
              ship.country,
            ]
              .filter(Boolean)
              .join(", ")
        );
      for (const item of order.items) {
        body.push(
          item.quantity +
            " x " +
            item.name +
            (item.sweetener ? " (" + item.sweetener + ")" : "") +
            " - INR " +
            (item.quantity * item.price).toFixed(2)
        );
        for (const part of item.box?.items || [])
          body.push("  " + part.quantity + " x " + part.name + " per box");
      }
      if (order.gstAmount) body.push("GST INR " + order.gstAmount.toFixed(2));
      body.push(
        "Total INR " + order.totalAmount.toFixed(2),
        "Payment method: " + order.paymentMethod
      );
      if (order.instructions)
        body.push("Order instructions: " + order.instructions);
      body.push(
        "Store support: " + env.STORE_CONTACT_EMAIL,
        env.STORE_CONTACT_PHONES
      );
      await sendEmail(
        env,
        messageId,
        job.recipient,
        "Laddu Zabardast order " + job.event + " – " + order.id,
        body.join("\n"),
        attachments
      );
      await env.DB.prepare(
        "UPDATE order_mail SET sent_at=CURRENT_TIMESTAMP WHERE order_id=? AND event=? AND kind=?"
      )
        .bind(...key)
        .run();
    } catch {
      console.error(
        "Order email delivery pending",
        job.order_id,
        job.event,
        job.kind
      );
      await env.DB.prepare(
        "UPDATE order_mail SET due=unixepoch()+? WHERE order_id=? AND event=? AND kind=? AND attempts=?"
      )
        .bind(Math.min(3600, 30 * 2 ** job.attempts), ...key, job.attempts)
        .run();
    }
  }
}
