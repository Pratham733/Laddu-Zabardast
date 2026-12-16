import { pinPattern } from "../../laddu-zabardast-fe/src/constants/delivery";
import { currentUser } from "./accounts";
import { Env, payload, RequestError, str } from "./common";
import prefixDays from "../../laddu-zabardast-be/src/delivery/delivery-days.json";

interface Zone {
  prefix: string;
  label: string;
  minDays: number;
  maxDays: number;
  fee: number;
}

interface Offer {
  id: string;
  title: string;
  minimum: number;
  type: "free_delivery" | "order_discount";
  amount: number;
  active: boolean;
}

async function deliverySettings(env: Env) {
  const { results } = await env.DB.prepare(
    "SELECT kind, rules FROM delivery_settings"
  ).all<{ kind: string; rules: string }>();
  const zones: Zone[] = JSON.parse(results.find(row => row.kind === "zones")?.rules || "[]");
  const offers: Offer[] = JSON.parse(results.find(row => row.kind === "offers")?.rules || "[]");
  return { zones, offers };
}

export async function deliveryQuote(env: Env, pin: string, subtotalPaise: number) {
  const { zones, offers } = await deliverySettings(env);
  const valid = pinPattern.test(pin);
  const zone = valid
    ? zones.filter(rule => pin.startsWith(rule.prefix))
      .reduce<Zone | undefined>((best, rule) => !best || best.prefix.length < rule.prefix.length ? rule : best, undefined)
    : undefined;
  const configuredDays = valid ? Object.entries(prefixDays)
    .filter(([prefix, days]) => pin.startsWith(prefix) && Number.isInteger(days) && days > 0)
    .sort(([a], [b]) => b.length - a.length)[0]?.[1] : undefined;
  const fee = zone ? Math.round(zone.fee * 100) : 0;
  const available = offers.filter(offer => offer.active);
  const savings = (offer: Offer) => offer.type === "free_delivery"
    ? fee
    : Math.min(Math.round(offer.amount * 100), Math.max(0, subtotalPaise - 1));
  const offer = available.filter(rule => Math.round(rule.minimum * 100) <= subtotalPaise && savings(rule) > 0)
    .reduce<Offer | undefined>((best, rule) => !best || savings(rule) > savings(best) ? rule : best, undefined);
  return {
    zone: zone?.label ?? null,
    minDays: configuredDays ?? zone?.minDays ?? null,
    maxDays: configuredDays ?? zone?.maxDays ?? null,
    serviceable: valid && (zones.length === 0 || !!zone || configuredDays !== undefined),
    deliveryFee: offer?.type === "free_delivery" ? 0 : fee / 100,
    orderDiscount: offer?.type === "order_discount" ? savings(offer) / 100 : 0,
    offerTitle: offer?.title ?? null,
    offers: available.map(({ title, minimum, type, amount }) => ({ title, minimum, type, amount })),
  };
}

function ruleMoney(value: unknown) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 ||
    value > 1000000 || Math.abs(value * 100 - Math.round(value * 100)) > 0.00001)
    throw new RequestError("Enter a valid amount with up to two decimal places");
  return value;
}

function ruleRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new RequestError("Invalid delivery setting");
  return value as Record<string, unknown>;
}

function zoneFrom(value: unknown): Zone {
  const { prefix, label, minDays, maxDays, fee } = ruleRecord(value);
  if (typeof prefix !== "string" || !/^(?:[1-9][0-9]{0,5})?$/.test(prefix) ||
    typeof minDays !== "number" || typeof maxDays !== "number" ||
    !Number.isInteger(minDays) || !Number.isInteger(maxDays) ||
    minDays < 1 || maxDays < minDays || maxDays > 90 ||
    !str(label) || str(label).length > 80)
    throw new RequestError("Enter a zone name, PIN prefix, and a valid delivery range");
  return { prefix, label: str(label), minDays, maxDays, fee: ruleMoney(fee) };
}

function offerFrom(value: unknown): Offer {
  const { id, title, minimum, type, amount, active } = ruleRecord(value);
  if (typeof id !== "string" || !/^[\w-]{1,80}$/.test(id) ||
    !str(title) || str(title).length > 100 || typeof active !== "boolean" ||
    (type !== "free_delivery" && type !== "order_discount"))
    throw new RequestError("Enter an offer name and type");
  const discount = type === "order_discount" ? ruleMoney(amount) : 0;
  if (type === "order_discount" && discount === 0)
    throw new RequestError("Enter a positive order discount");
  return { id, title: str(title), minimum: ruleMoney(minimum), type, amount: discount, active };
}

export async function deliveryRoute(request: Request, env: Env, path: string) {
  if (path === "/delivery/quote" && request.method === "GET") {
    const params = new URL(request.url).searchParams;
    const pin = str(params.get("pin"));
    if (!pinPattern.test(pin)) throw new RequestError("Enter a valid six-digit Indian PIN code");
    const subtotal = ruleMoney(Number(params.get("subtotal") ?? 0));
    return Response.json(await deliveryQuote(env, pin, Math.round(subtotal * 100)));
  }
  if (path !== "/admin/delivery" && path !== "/admin/offers") return;
  if ((await currentUser(request, env)).role !== "admin")
    throw new RequestError("admin access required", 403);
  const kind = path === "/admin/delivery" ? "zones" : "offers";
  if (request.method === "GET") {
    const saved = await env.DB.prepare("SELECT rules,revision FROM delivery_settings WHERE kind=?")
      .bind(kind).first<{ rules: string; revision: number }>();
    return Response.json({ rules: JSON.parse(saved?.rules || "[]"), revision: saved?.revision ?? 0 });
  }
  if (request.method !== "PUT") throw new RequestError("method not allowed", 405);
  const { rules, revision } = await payload(request);
  if (typeof revision !== "number" || !Number.isSafeInteger(revision) || revision < 0)
    throw new RequestError("Invalid settings revision");
  if (!Array.isArray(rules) || rules.length > 200)
    throw new RequestError("Enter up to 200 rules");
  const entries = kind === "zones" ? rules.map(zoneFrom) : rules.map(offerFrom);
  if (new Set(entries.map(entry => "prefix" in entry ? entry.prefix : entry.id)).size !== entries.length)
    throw new RequestError("Each PIN prefix or offer ID must be unique");
  const encoded = JSON.stringify(entries);
  const saved = await (revision === 0
    ? env.DB.prepare("INSERT INTO delivery_settings VALUES (?,?,1) ON CONFLICT DO NOTHING").bind(kind, encoded)
    : env.DB.prepare("UPDATE delivery_settings SET rules=?,revision=revision+1 WHERE kind=? AND revision=?").bind(encoded, kind, revision)).run();
  if (!saved.meta.changes) throw new RequestError("Settings changed. Reload the rules and try again.", 409);
  return Response.json({ rules: entries, revision: revision + 1 });
}
