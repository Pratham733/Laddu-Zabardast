import { imageSize } from "image-size";
import { readInvoiceTax } from "./invoice-tax";
import { currentUser, UserRow, userView } from "./accounts";
import { Env, payload, RequestError, str } from "./common";
import { boxPieceCount } from "../../laddu-zabardast-fe/src/lib/laddu-box-pricing";

type Fields = Record<string, unknown>;
function money(v: unknown) {
  if (
    typeof v !== "number" ||
    !Number.isSafeInteger(Math.round(v * 100)) ||
    v <= 0 ||
    Math.abs(v * 100 - Math.round(v * 100)) > 0.00001
  )
    throw new RequestError(
      "price must be positive with at most two decimal places"
    );
  return v;
}
function details(raw: unknown) {
  const fields: Record<string, string> = {};
  for (const [key, limit] of Object.entries({
    ingredients: 1000,
    allergens: 500,
    shelfLife: 120,
    storage: 500,
  })) {
    const value = str((raw as Fields)?.[key]);
    if ([...value].length > limit)
      throw new RequestError("product detail exceeds length limit");
    if (value) fields[key] = value;
  }
  return fields;
}

function productPacket(id: string, body: Fields, previous?: Fields) {
  const name = str(body.name),
    category = str(body.category),
    imageUrl = str(body.imageUrl),
    price = money(body.price);
  if (!name || !category || !imageUrl)
    throw new RequestError("name, category and imageUrl required");
  const prices: Record<string, number> = { jaggery: price };
  const addOns: Record<string, number> | undefined = body.sweetenerAddOns === undefined ? undefined : {};
  if (addOns) {
    for (const [key, value] of Object.entries(body.sweetenerAddOns || {})) {
      if (!["jaggery", "honey", "sugarfree"].includes(key))
        throw new RequestError("invalid sweetener");
      const amount = typeof value === "number" && value < 0
        ? -money(-value) : value === 0 ? 0 : money(value);
      addOns[key] = amount;
      prices[key] = money((Math.round(price * 100) + Math.round(amount * 100)) / 100);
    }
    if (Object.hasOwn(addOns, "jaggery")) prices.standard = price;
  } else {
    const submittedPrices = body.sweetenerPrices || {};
    const hasBaseOption = Object.hasOwn(submittedPrices, "standard");
    for (const [key, val] of Object.entries(submittedPrices)) {
      if (!hasBaseOption && key === "jaggery") continue;
      if (!["standard", "jaggery", "honey", "sugarfree"].includes(key))
        throw new RequestError("invalid sweetener");
      const variantPrice = money(val);
      if (key === "standard" && variantPrice !== price)
        throw new RequestError("The Standard option must match the product’s base price");
      prices[key] = variantPrice;
    }
  }
  const variants: Record<string, Record<string, string>> = {};
  for (const [key, val] of Object.entries(body.variantDetails || {})) {
    if (!["jaggery", "honey", "sugarfree"].includes(key))
      throw new RequestError("invalid sweetener");
    variants[key] = details(val);
  }
  const weight = str(body.weight);
  const rawPacks = body.packSizes ?? [];
  if (!Array.isArray(rawPacks) || rawPacks.length > 20) throw new RequestError("Add up to 20 sizes");
  const normalizeLabel = (label: string) => label.toLowerCase().replace(/\s/g, "");
  const labels = new Set([normalizeLabel(weight || "Standard size")]);
  const ids = new Set<string>();
  const base = prices.standard ?? prices.jaggery;
  const minimumAdjustment = Math.min(...Object.values(prices)) - base;
  const packSizes = rawPacks.map(entry => {
    const packId = str(entry?.id);
    const label = str(entry?.label);
    const normalized = normalizeLabel(label);
    if (!/^[\w-]{1,64}$/.test(packId) || ids.has(packId) || !label || label.length > 36 || labels.has(normalized))
      throw new RequestError("Each size needs a unique ID and label");
    const packPrice = money(entry?.price);
    if (category === "laddu" && Math.round((packPrice + minimumAdjustment) * 100) <= 0)
      throw new RequestError("Size prices must stay positive with sweetener adjustments");
    ids.add(packId);
    labels.add(normalized);
    return { id: packId, label, price: packPrice };
  });
  if (category === "laddu") {
    const priorPacks = Array.isArray(previous?.packSizes) ? previous.packSizes : [];
    const sameMeasurement = previous?.category === category && str(previous.weight) === weight &&
      priorPacks.length === packSizes.length && packSizes.every((pack, index) => pack.label === str(priorPacks[index]?.label));
    if (!sameMeasurement) {
      const counts = [boxPieceCount(weight), ...packSizes.map(pack => boxPieceCount(pack.label))];
      if (counts.some(count => count === undefined)) throw new RequestError("Enter a laddu count for each box size");
      if (new Set(counts).size !== counts.length) throw new RequestError("Each box size needs a different laddu count");
    }
  }
  return {
    id,
    _id: id,
    name,
    key: name.toLowerCase().replaceAll(" ", "_"),
    category,
    productType: category,
    imageUrl,
    price,
    description: str(body.description),
    weight,
    packSizes: packSizes.length ? packSizes : undefined,
    invoiceTax: readInvoiceTax(body.invoiceTax),
    available: body.available !== false,
    bestSeller: body.bestSeller === true,
    newArrival: body.newArrival === true,
    sweetenerPrices: category === "laddu" ? prices : undefined,
    sweetenerAddOns: category === "laddu" ? addOns : undefined,
    foodDetails: details(body.foodDetails),
    variantDetails: variants,
  };
}

async function upload(request: Request, env: Env) {
  if (Number(request.headers.get("Content-Length")) > 11 * 1024 * 1024)
    throw new RequestError("file too large");
  const file = (await request.formData()).get("image");
  if (
    !file ||
    typeof file === "string" ||
    !file.size ||
    file.size > 10 * 1024 * 1024
  )
    throw new RequestError("choose an image up to 10 MB");
  const data = new Uint8Array(await file.arrayBuffer());
  let info;
  try {
    info = imageSize(data);
  } catch {
    throw new RequestError("invalid product photo");
  }
  if (
    !info.type ||
    !["jpg", "png", "webp"].includes(info.type) ||
    !info.width ||
    !info.height ||
    info.width * info.height > 24000000 ||
    Math.max(info.width, info.height) > 12000
  )
    throw new RequestError("unsupported image type or dimensions");
  const extension = file.name.split(".").pop()?.toLowerCase();
  if ((extension === "jpeg" ? "jpg" : extension) !== info.type)
    throw new RequestError("image content does not match its extension");
  const filename = crypto.randomUUID() + "." + info.type;
  await env.IMAGES.put("products/" + filename, data, {
    httpMetadata: {
      contentType: info.type === "jpg" ? "image/jpeg" : "image/" + info.type,
    },
  });
  const url = env.R2_PUBLIC_BASE_URL
    ? env.R2_PUBLIC_BASE_URL.replace(/\/$/, "") + "/products/"
    : new URL(request.url).origin + "/uploads/";
  return Response.json({
    success: true,
    filename,
    imageUrl: url + filename,
    message: "Image uploaded successfully",
  });
}

export async function adminRoute(request: Request, env: Env, path: string) {
  const method = request.method;
  if (method === "GET" && /^\/uploads\/[\w.-]+$/.test(path)) {
    const stored = await env.IMAGES.get(
      "products/" + path.slice("/uploads/".length)
    );
    if (!stored) throw new RequestError("image not found", 404);
    return new Response(stored.body, {
      headers: {
        "Content-Type":
          stored.httpMetadata?.contentType || "application/octet-stream",
        "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
        ETag: stored.httpEtag,
        "X-Content-Type-Options": "nosniff",
      },
    });
  }
  const product =
    /^\/(?:products\/(create|edit|delete)|add-product)(?:\/([^/]+))?$/.exec(
      path
    );
  const banner =
    /^\/admin\/(?:banners|banner\/(create|edit|delete)(?:\/([^/]+))?)$/.exec(
      path
    );
  const users = /^\/(?:admin\/)?users(?:\/(?:delete\/)?([^/]+))?$/.exec(path);
  if (
    !(product && method !== "GET") &&
    !banner &&
    !users &&
    path !== "/upload-product-image" &&
    !(path === "/storefront/settings" && method === "PUT")
  )
    return;
  if ((await currentUser(request, env)).role !== "admin")
    throw new RequestError("access denied", 403);
  if (path === "/upload-product-image" && method === "POST")
    return upload(request, env);
  if (path === "/storefront/settings") {
    const { hiddenShortcuts } = await payload(request);
    if (
      !Array.isArray(hiddenShortcuts) ||
      !hiddenShortcuts.every((k) =>
        [
          "bestsellers",
          "new",
          "all",
          "laddu",
          "pickle",
          "gifts",
          "custom-box",
        ].includes(k)
      ) ||
      new Set(hiddenShortcuts).size !== hiddenShortcuts.length
    )
      throw new RequestError("invalid or duplicate storefront shortcut");
    await env.DB.prepare(
      "INSERT INTO storefront_settings VALUES ('home',?) ON CONFLICT(id) DO UPDATE SET shortcuts=excluded.shortcuts"
    )
      .bind(JSON.stringify(hiddenShortcuts))
      .run();
    return Response.json({ hiddenShortcuts });
  }
  if (product) {
    const id = product[2];
    const original = id
      ? await env.DB.prepare("SELECT packet FROM products WHERE id=?")
          .bind(id)
          .first<string>("packet")
      : null;
    if (id && !original) throw new RequestError("product not found");
    let saved;
    if (method === "POST" && !id) {
      saved = productPacket(crypto.randomUUID(), await payload(request));
      await env.DB.prepare("INSERT INTO products(packet) VALUES (?)")
        .bind(JSON.stringify(saved))
        .run();
    } else if (method === "PUT" && id && original) {
      const previous = JSON.parse(original);
      saved = productPacket(id, { ...previous, ...(await payload(request)) }, previous);
      const result = await env.DB.prepare(
        "UPDATE products SET packet=? WHERE id=? AND packet=?"
      )
        .bind(JSON.stringify(saved), id, original)
        .run();
      if (!result.meta.changes)
        throw new RequestError("product changed, refresh and retry", 409);
    } else if (method === "DELETE" && id)
      await env.DB.prepare("DELETE FROM products WHERE id=?").bind(id).run();
    else throw new RequestError("method not allowed", 405);
    const rows = await env.DB.prepare(
      "SELECT packet FROM products ORDER BY rowid"
    ).all<{ packet: string }>();
    return Response.json(
      {
        success: true,
        product: saved,
        products: rows.results.map((x) => JSON.parse(x.packet)),
      },
      { status: method === "POST" ? 201 : 200 }
    );
  }
  if (banner) {
    if (path === "/admin/banners" && method === "GET") {
      const rows = await env.DB.prepare(
        "SELECT packet FROM banners ORDER BY json_extract(packet,'$.order'),id"
      ).all<{ packet: string }>();
      return Response.json(rows.results.map((x) => JSON.parse(x.packet)));
    }
    const id = banner[2] || "ban_" + crypto.randomUUID().slice(0, 8);
    if (method === "DELETE" && banner[1] === "delete") {
      const result = await env.DB.prepare("DELETE FROM banners WHERE id=?")
        .bind(id)
        .run();
      if (!result.meta.changes) throw new RequestError("banner not found");
      return Response.json({ message: "Banner deleted successfully" });
    }
    const creating = method === "POST" && banner[1] === "create";
    if (!creating && !(method === "PUT" && banner[1] === "edit"))
      throw new RequestError("method not allowed", 405);
    const body = await payload(request);
    if (!str(body.name) || !str(body.imageURL))
      throw new RequestError("banner name and imageURL required");
    const packet = {
      ...body,
      id,
      key: str(body.key) || "banner",
      buttonLink: str(body.buttonLink) || "/shop",
      buttonText: str(body.buttonText) || "Shop Now",
      order:
        Number(body.order) ||
        ((await env.DB.prepare(
          "SELECT count(*) AS n FROM banners"
        ).first<number>("n")) || 0) + 1,
    };
    const result = creating
      ? await env.DB.prepare("INSERT INTO banners VALUES (?,?)")
          .bind(id, JSON.stringify(packet))
          .run()
      : await env.DB.prepare("UPDATE banners SET packet=? WHERE id=?")
          .bind(JSON.stringify(packet), id)
          .run();
    if (!result.meta.changes) throw new RequestError("banner not found");
    return Response.json(
      creating ? packet : { message: "Banner updated successfully" },
      { status: creating ? 201 : 200 }
    );
  }
  if (users) {
    if (method === "GET" && !users[1]) {
      const rows = await env.DB.prepare("SELECT * FROM users").all<UserRow>();
      return Response.json({ users: rows.results.map(userView) });
    }
    const id = users[1];
    if (id && method === "GET") {
      const user = await env.DB.prepare("SELECT * FROM users WHERE id=?")
        .bind(id)
        .first<UserRow>();
      if (!user) throw new RequestError("user not found", 404);
      return Response.json({ user: userView(user) });
    }
    if (id && method === "DELETE") {
      const saved = await env.DB.prepare("DELETE FROM users WHERE id=?")
        .bind(id)
        .run();
      if (!saved.meta.changes) throw new RequestError("user not found");
      return Response.json({ message: "User deleted successfully" });
    }
  }
  throw new RequestError("method not allowed", 405);
}
