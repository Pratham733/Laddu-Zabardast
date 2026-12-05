import { digest, type Env, payload, RequestError, sendEmail, str } from "./common";

const enquiryEmail = "snaptechnotrade@gmail.com";

export async function storefrontContactRoute(request: Request, env: Env, path: string) {
  if (path !== "/storefront/enquiries" || request.method !== "POST") return;

  const { name, email, phone, message, requestId } = await payload(request, 32_000);
  const contact = { name: str(name), email: str(email), phone: str(phone), message: str(message) };
  const id = str(requestId).toLowerCase();
  if (!/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/.test(id)) throw new RequestError("Invalid enquiry request");
  if (!contact.name || contact.name.length > 100 || /[\r\n]/.test(contact.name)) throw new RequestError("Enter your name");
  if (contact.email.length > 254 || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(contact.email)) throw new RequestError("Enter a valid email address");
  if (!/^\+?[\d().\s-]{7,24}$/.test(contact.phone) || !/^\d{7,15}$/.test(contact.phone.replace(/\D/g, "")) || /[\r\n]/.test(contact.phone)) {
    throw new RequestError("Enter a valid phone number");
  }
  if (!contact.message || contact.message.length > 3000) throw new RequestError("Enter a message of up to 3,000 characters");

  const hour = Math.floor(Date.now() / 3600000);
  const client = await digest(`${hour}:${request.headers.get("CF-Connecting-IP") || "unknown"}`);
  const [, allowance] = await env.DB.batch([
    env.DB.prepare("DELETE FROM storefront_enquiry_limits WHERE hour<?").bind(hour - 1),
    env.DB.prepare("INSERT INTO storefront_enquiry_limits VALUES (?,?,1) ON CONFLICT(client) DO UPDATE SET attempts=attempts+1 WHERE attempts<5")
      .bind(client, hour),
  ]);
  if (!allowance.meta.changes) throw new RequestError("Too many enquiries. Try again later or email us directly.", 429);

  try {
    const key = "storefront-enquiry-" + await digest(JSON.stringify([id, contact]));
    const text = `Name: ${contact.name}\nEmail: ${contact.email}\nPhone: ${contact.phone}\n\nMessage\n${contact.message}`;
    await sendEmail(env, key, enquiryEmail, "Laddu Zabardast enquiry", text, undefined, contact.email);
  } catch {
    throw new RequestError("Could not send your enquiry. Try again or email us directly.", 503);
  }
  return Response.json({ sent: true });
}
