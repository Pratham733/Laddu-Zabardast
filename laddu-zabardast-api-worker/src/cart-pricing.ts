import { digest, type Env, RequestError, str } from "./common";
import { customBoxInvoiceTax } from "./invoice-tax";
import { orderItemQuantity, orderItemRecord } from "./order-item-validation";
import type { BoxItem, Line, Product } from "./shopping-models";
import { invoiceTaxForProduct } from "../../laddu-zabardast-fe/src/lib/invoice-gst";
import { boxPieceCount, boxSweetenerTotals, BOX_SWEETENERS, getLadduBoxPack, LADDU_BOX_VARIETIES } from "../../laddu-zabardast-fe/src/lib/laddu-box-pricing";

async function loadCatalog(env: Env, inputs: Record<string, unknown>[]) {
  const ids = new Set<string>();
  for (const input of inputs) {
    if (input.box) {
      const box = orderItemRecord(input.box);
      if ((box.size === 9 || box.size === 16) && Array.isArray(box.items) && box.items.length <= LADDU_BOX_VARIETIES[box.size]) {
        for (const component of box.items) {
          if (component && typeof component === "object") ids.add(str(component.productId));
        }
      }
    } else ids.add(str(input.productId || input.id));
  }
  const { results } = await env.DB.prepare(
    "SELECT packet FROM products WHERE id IN (SELECT value FROM json_each(?))"
  )
    .bind(JSON.stringify([...ids]))
    .all<{ packet: string }>();
  const catalog = new Map<string, Product>();
  for (const row of results) {
    const product: Product = JSON.parse(row.packet);
    if (product.available) catalog.set(product.id, product);
  }
  return catalog;
}

async function priceCustomBox(
  env: Env, input: Record<string, unknown>, catalog: Map<string, Product>, count: number, refresh: boolean
): Promise<Line> {
  const selection = orderItemRecord(input.box);
  if (input.productId || input.packId || (input.sweetener && input.sweetener !== selection.sweetener))
    throw new RequestError("invalid custom box line");
  const sweetener = BOX_SWEETENERS.find(choice => choice === selection.sweetener);
  if (selection.sweetener !== undefined && !sweetener) throw new RequestError("Invalid box sweetener");
  const size = selection.size;
  if ((size !== 9 && size !== 16) || !Array.isArray(selection.items)) {
    throw new RequestError("Choose a box of 9 or 16 laddus");
  }
  const varieties = LADDU_BOX_VARIETIES[size];
  const pieces = size / varieties;
  if (selection.items.length !== varieties) {
    throw new RequestError(`Choose exactly ${varieties} different varieties for a box of ${size}`);
  }
  const components: BoxItem[] = [];
  const contents: Parameters<typeof boxSweetenerTotals>[0] = [];
  for (const raw of selection.items) {
    const component = orderItemRecord(raw);
    const product = catalog.get(str(component.productId));
    const pack = product && getLadduBoxPack(product, size);
    if (!product || !pack) throw new RequestError("Choose available laddus sold by the box");
    if (components.some((c) => c.productId === product.id))
      throw new RequestError("duplicate box component");
    const amount = orderItemQuantity(component.quantity);
    if (amount !== pieces) throw new RequestError(`Choose ${pieces} laddus of each variety`);
    components.push({
      productId: product.id,
      name: product.name,
      quantity: amount,
    });
    contents.push({ product, pack, quantity: amount });
  }
  const { basePrice, prices } = boxSweetenerTotals(contents);
  const selectedPrice = sweetener ? prices[sweetener] : basePrice;
  if (selectedPrice === undefined && !refresh)
    throw new RequestError("The selected sweetener is unavailable for one or more laddus in this box");
  components.sort((a, b) => (a.productId < b.productId ? -1 : 1));
  const key =
    size +
    ";" +
    components
      .map(
        (c) =>
          new TextEncoder().encode(c.productId).length +
          ":" +
          c.productId +
          ":" +
          c.quantity +
          ";"
      )
      .join("") + (sweetener ? "sweetener:" + sweetener : "");
  return {
    id: "box-" + (await digest(key)),
    quantity: count,
    price: selectedPrice ?? (typeof input.price === "number" ? input.price : basePrice),
    boxBasePrice: basePrice,
    category: "laddu",
    name: "Custom Laddu Box (" + size + ")",
    invoiceTax: customBoxInvoiceTax(env),
    sweetener,
    sweetenerPrices: prices,
    sweetenerUnavailable: selectedPrice === undefined || undefined,
    box: { size, items: components, sweetener },
  };
}

function priceProduct(
  input: Record<string, unknown>, catalog: Map<string, Product>, count: number, refresh: boolean
): Line {
  const product = catalog.get(str(input.productId || input.id));
  if (!product) throw new RequestError("product unavailable");
  const packId = str(input.packId);
  const pack = product.packSizes?.find(size => size.id === packId);
  const packUnavailable = Boolean(packId && !pack);
  if (packUnavailable && !refresh) throw new RequestError("selected size unavailable");
  const defaultSweetener = product.sweetenerPrices?.standard === undefined ? "jaggery" : "standard";
  const choice =
    str(input.sweetener) || (product.category === "laddu" ? defaultSweetener : "");
  const prices =
    product.category === "laddu"
      ? { [defaultSweetener]: product.price, ...product.sweetenerPrices }
      : undefined;
  if (pack && prices) {
    const offset = Math.round(pack.price * 100) - Math.round(prices[defaultSweetener] * 100);
    for (const key of Object.keys(prices)) prices[key] = (Math.round(prices[key] * 100) + offset) / 100;
  }
  let price = choice
    ? prices && Object.hasOwn(prices, choice) ? prices[choice] : undefined
    : pack?.price ?? product.price;
  const unavailable = !!(refresh && choice && price === undefined);
  if ((unavailable || packUnavailable) && typeof input.price === "number") price = input.price;
  if (typeof price !== "number" || !Number.isFinite(price) || price <= 0)
    throw new RequestError("selected option unavailable");
  return {
    id: product.id + (packId ? ":pack:" + packId : "") + (choice && choice !== "jaggery" ? ":" + choice : ""),
    productId: product.id,
    invoiceTax: invoiceTaxForProduct(product.invoiceTax, product.category),
    packId: packId || undefined,
    boxSize: product.category === "laddu" ? boxPieceCount(pack?.label ?? product.weight) : undefined,
    packUnavailable: packUnavailable || undefined,
    quantity: count,
    name: pack ? `${product.name} (${pack.label})` : packUnavailable ? str(input.name) || product.name : product.name,
    price,
    imageUrl: product.imageUrl,
    category: product.category,
    description: product.description,
    sweetener: choice || undefined,
    sweetenerPrices: prices,
    sweetenerAddOns: product.sweetenerAddOns,
    sweetenerUnavailable: unavailable || undefined,
  };
}

export async function priceItems(
  env: Env,
  items: unknown,
  skipped?: string[],
  refresh = false
): Promise<Line[]> {
  if (!Array.isArray(items)) throw new RequestError("items must be an array");
  const inputs = items.map(orderItemRecord);
  const catalog = await loadCatalog(env, inputs);
  const priced: Line[] = [];
  for (const input of inputs) {
    try {
      const count = orderItemQuantity(input.quantity);
      const line = input.box
        ? await priceCustomBox(env, input, catalog, count, refresh)
        : priceProduct(input, catalog, count, refresh);
      priced.push(line);
    } catch (error) {
      if (!skipped || !(error instanceof RequestError)) throw error;
      skipped.push(str(input.name) || "Item from previous order");
    }
  }
  return priced;
}
