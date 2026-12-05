import { useRef, useState, type FormEvent } from "react";
import { Mail, Phone } from "lucide-react";
import { Button } from "@/components/ui/button-new";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { apiClient } from "@/routes/apiClient";

const enquiryEmail = "snaptechnotrade@gmail.com";
const enquiryPhone = "8178510740";
// Enter the store's FSSAI licence or registration number here.
const fssaiNumber = "22722926000660";

export function ContactFooter() {
  const [status, setStatus] = useState<"sending" | "sent" | "error">();
  const attempt = useRef<{ signature: string; id: string }>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === "sending") return;
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    const signature = JSON.stringify(fields);
    if (attempt.current?.signature !== signature) attempt.current = { signature, id: crypto.randomUUID() };
    setStatus("sending");
    try {
      const result = await apiClient<{ sent: boolean }>("/storefront/enquiries", {
        method: "POST",
        body: JSON.stringify({ ...fields, requestId: attempt.current.id }),
      });
      if (!result.sent) throw new Error("Enquiry was not accepted");
      form.reset();
      attempt.current = undefined;
      setStatus("sent");
    } catch {
      setStatus("error");
    }
  }

  return <section className="mx-auto mb-5 grid max-w-5xl gap-6 text-left text-foreground md:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)] md:gap-10" aria-label="Store contact and enquiries">
    <div className="min-w-0">
      <h2 className="text-xl font-semibold">Contact Laddu Zabardast</h2>
      <ul className="mt-3 space-y-1 text-sm">
        <li><a className="inline-flex min-h-10 items-center gap-2 underline underline-offset-4" href={`tel:+91${enquiryPhone}`}>
          <Phone className="size-4 shrink-0 text-primary" aria-hidden="true" />{enquiryPhone}
        </a></li>
        <li><a className="inline-flex min-h-10 max-w-full items-center gap-2 underline underline-offset-4" href={`mailto:${enquiryEmail}`}>
          <Mail className="size-4 shrink-0 text-primary" aria-hidden="true" /><span className="break-all">{enquiryEmail}</span>
        </a></li>
      </ul>
      {fssaiNumber && <p className="mt-2 text-sm text-muted-foreground">FSSAI number <span className="font-medium tabular-nums text-foreground">{fssaiNumber}</span></p>}
    </div>
    <form onSubmit={submit} aria-busy={status === "sending"} className="min-w-0 space-y-4 rounded-xl border bg-card p-4 sm:p-5">
      <h2 className="text-xl font-semibold">Get in Touch</h2>
      <fieldset disabled={status === "sending"} className="grid min-w-0 gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="enquiry-name">Name</Label>
          <Input id="enquiry-name" name="name" className="mt-1 min-h-11" autoComplete="name" required maxLength={100} />
        </div>
        <div>
          <Label htmlFor="enquiry-email">Email address</Label>
          <Input id="enquiry-email" name="email" type="email" className="mt-1 min-h-11" autoComplete="email" required maxLength={254} />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="enquiry-phone">Phone number</Label>
          <Input id="enquiry-phone" name="phone" type="tel" className="mt-1 min-h-11" autoComplete="tel" required maxLength={24} />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="enquiry-message">Your message</Label>
          <Textarea id="enquiry-message" name="message" className="mt-1" rows={4} required maxLength={3000} />
        </div>
      </fieldset>
      <Button type="submit" className="min-h-11" disabled={status === "sending"}>{status === "sending" ? "Sending…" : "Send message"}</Button>
      {status === "sent" && <p role="status" className="text-sm">Your message was sent.</p>}
      {status === "error" && <p role="alert" className="text-sm text-destructive">Could not send your message. Try again or <a className="underline" href={`mailto:${enquiryEmail}`}>email us directly</a>.</p>}
    </form>
  </section>;
}
