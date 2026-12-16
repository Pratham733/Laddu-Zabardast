import { adminUserContacts } from "./admin-user-contacts";
import { adminRoute } from "./catalog-admin";
import { reviewRoute } from "./reviews";
import { googleRoute } from "./google";
import { invoiceRoute, flushMail } from "./invoices";
import { shoppingRoute } from "./shopping";
import { Env, RequestError } from "./common";
import { accountRoute } from "./accounts";
import { deliveryRoute } from "./delivery";
import { storefrontContactRoute } from "./storefront-contact";
import { getLadduBoxPack } from "../../laddu-zabardast-fe/src/lib/laddu-box-pricing";
import type { Product } from "./shopping-models";
async function packets<T = unknown>(statement: D1PreparedStatement): Promise<T[]> {
  const { results } = await statement.all<{ packet: string }>();
  return results.map((row) => JSON.parse(row.packet));
}

function fail(message: string, status = 400): Response {
  return new Response(message + "\n", { status });
}

async function handle(request: Request, env: Env): Promise<Response> {
  if (request.method === "OPTIONS") return new Response(null, { status: 204 });

  const { pathname, searchParams } = new URL(request.url);
  const contact = await storefrontContactRoute(request, env, pathname);
  if (contact) return contact;
  const delivery = await deliveryRoute(request, env, pathname);
  if (delivery) return delivery;
  const google = await googleRoute(request, env, pathname);
  if (google) return google;
  if (pathname === "/admin/user-contacts") return adminUserContacts(request, env);
  const admin = await adminRoute(request, env, pathname);
  if (admin) return admin;
  const review = await reviewRoute(request, env, pathname);
  if (review) return review;
  const account = await accountRoute(request, env, pathname);
  if (account) return account;
  const shopping = await shoppingRoute(request, env, pathname);
  if (shopping) return shopping;
  const invoice = await invoiceRoute(request, env, pathname);
  if (invoice) return invoice;
  if (request.method !== "GET") return fail("Method not available", 405);
  switch (pathname) {
    case "/health":
      return new Response("OK\n");
    case "/storefront/contact":
      return Response.json({
        email: env.STORE_CONTACT_EMAIL,
        phones: env.STORE_CONTACT_PHONES.split(",")
          .map((phone) => phone.trim())
          .filter(Boolean),
      });
    case "/storefront/settings": {
      const shortcuts = await env.DB.prepare(
        "SELECT shortcuts FROM storefront_settings WHERE id='home'"
      ).first<string>("shortcuts");
      return Response.json({
        hiddenShortcuts: shortcuts ? JSON.parse(shortcuts) : [],
      });
    }
    case "/banner":
      return Response.json(
        await packets(
          env.DB.prepare(
            "SELECT packet FROM banners WHERE json_extract(packet,'$.isActive')=1 ORDER BY json_extract(packet,'$.order'), id"
          )
        )
      );
    case "/add-product":
    case "/products": {
      const boxedLaddus = searchParams.get("pack") === "box";
      const category = boxedLaddus ? "laddu" : searchParams.get("category");
      const query =
        category && category !== "all"
          ? env.DB.prepare(
              "SELECT packet FROM products WHERE category=? ORDER BY rowid"
            ).bind(category)
          : env.DB.prepare("SELECT packet FROM products ORDER BY rowid");
      const products = await packets<Product>(query);
      return Response.json({ products: boxedLaddus ? products.filter(product => product.available && getLadduBoxPack(product)) : products });
    }
    case "/products/search": {
      const q = searchParams.get("q")?.trim();
      if (!q) return fail("query parameter 'q' is required");
      return Response.json({
        products: await packets(
          env.DB.prepare(
            "SELECT packet FROM products WHERE instr(lower(name),lower(?))>0 ORDER BY rowid LIMIT 10"
          ).bind(q)
        ),
      });
    }
    default: {
      const match = /^\/products\/([^/]+)$/.exec(pathname);
      const byQuery =
        pathname === "/get-product" || pathname === "/products/get-product";
      if (!match && !byQuery) return fail("page not found", 404);
      const id = byQuery
        ? searchParams.get("productId")?.trim()
        : decodeURIComponent(match![1]);
      if (!id) return fail("product ID is required");
      const packet = await env.DB.prepare(
        "SELECT packet FROM products WHERE id=?"
      )
        .bind(id)
        .first<string>("packet");
      return packet
        ? Response.json({ product: JSON.parse(packet) })
        : fail("product not found");
    }
  }
}

export default {
  async scheduled(_event, env) {
    await flushMail(env);
  },
  async fetch(request, env, ctx) {
    const origin = request.headers.get("Origin");
    const allowed = env.CORS_ORIGINS.split(",").map((value) => value.trim());
    if (origin && !allowed.includes(origin))
      return fail("Origin not allowed", 403);
    let response: Response;
    try {
      response = await handle(request, env);
      if (
        response.ok &&
        request.method !== "GET" &&
        /^\/(?:create-order|orders)(?:\/|$)/.test(new URL(request.url).pathname)
      ) {
        ctx.waitUntil(flushMail(env));
      }
    } catch (error) {
      response =
        error instanceof RequestError
          ? fail(error.message, error.status)
          : fail("Request failed", 500);
    }
    response.headers.set("Vary", "Origin");
    if (!response.headers.has("Cache-Control")) response.headers.set("Cache-Control", "private, no-store");
    if (origin) {
      response.headers.set("Access-Control-Allow-Origin", origin);
      response.headers.set("Access-Control-Allow-Credentials", "true");
      response.headers.set(
        "Access-Control-Allow-Methods",
        "GET, POST, PUT, PATCH, DELETE, OPTIONS"
      );
      response.headers.set(
        "Access-Control-Allow-Headers",
        "Content-Type, Authorization, Idempotency-Key"
      );
    }
    return response;
  },
} satisfies ExportedHandler<Env>;
