import Box from "@mui/material/Box";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button-new";
import { Input } from "@/components/ui/input";
import { ErrorState, LoadingState } from "@/components/store-feedback";
import { errorMessage, formatMoney } from "@/lib/store-display";
import { getStoreRules, saveStoreRules, type DeliveryZone, type StoreOffer } from "@/routes/delivery";

function RulesPanel<T>({ section, title, description, newRule, keyOf, summary, fields }: {
  section: "delivery" | "offers";
  title: string;
  description: string;
  newRule: () => T;
  keyOf: (rule: T) => string;
  summary: (rule: T) => ReactNode;
  fields: (rule: T, setRule: (rule: T) => void) => ReactNode;
}) {
  const [saved, setSaved] = useState<{ rules: T[]; revision: number }>();
  const [draft, setDraft] = useState<{ rule: T; index: number }>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => {
    setError("");
    setNotice("");
    setSaved(undefined);
    setDraft(undefined);
    void getStoreRules<T>(section).then(setSaved).catch(reason => setError(errorMessage(reason, "Could not load settings")));
  }, [section]);
  useEffect(load, [load]);

  async function save(rules: T[]) {
    if (!saved || busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      setSaved(await saveStoreRules(section, rules, saved.revision));
      setDraft(undefined);
      setNotice("Settings saved");
    } catch (reason) {
      setError(errorMessage(reason, "Could not save settings"));
    } finally {
      setBusy(false);
    }
  }
  if (!saved) return error ? <ErrorState message={error} onRetry={load} /> : <LoadingState label="Loading settings…" />;
  return <section className="space-y-4">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <Box><h2 className="text-lg font-semibold">{title}</h2><p className="mt-1 max-w-xl text-sm text-muted-foreground">{description}</p></Box>
      <Button type="button" disabled={busy || !!draft} onClick={() => setDraft({ rule: newRule(), index: -1 })}>
        {section === "delivery" ? "Add delivery zone" : "Add offer"}
      </Button>
    </header>
    {error && <p role="alert" className="text-sm text-destructive">{error} <button type="button" className="underline" onClick={load}>Reload settings</button></p>}
    {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
    {draft && <form className="space-y-3 rounded-lg border bg-card p-4" onSubmit={event => {
      event.preventDefault();
      const rules = [...saved.rules];
      if (draft.index < 0) rules.push(draft.rule);
      else rules[draft.index] = draft.rule;
      void save(rules);
    }}>
      <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">{fields(draft.rule, rule => setDraft({ ...draft, rule }))}</fieldset>
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
        <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
        <Button type="button" variant="outline" disabled={busy} onClick={() => setDraft(undefined)}>Cancel</Button>
      </Box>
    </form>}
    {!saved.rules.length && <p className="text-sm text-muted-foreground">No rules configured.</p>}
    <ul className="divide-y">
      {saved.rules.map((rule, index) => <li key={keyOf(rule)} className="flex flex-wrap items-center justify-between gap-3 py-3">
        <Box>{summary(rule)}</Box>
        <Box sx={{ display: "flex", gap: "0.5rem" }}>
          <Button type="button" variant="outline" disabled={busy || !!draft} onClick={() => setDraft({ rule, index })}>Edit</Button>
          <Button type="button" variant="ghost" disabled={busy || !!draft} onClick={() => void save(saved.rules.filter((_, i) => i !== index))}>Remove</Button>
        </Box>
      </li>)}
    </ul>
  </section>;
}

export function DeliveryPanel() {
  return <RulesPanel<DeliveryZone> section="delivery" title="Delivery zones"
    description="Add a full PIN code or a prefix. The most specific rule wins. A blank prefix covers all other PIN codes. Once you add a zone, unmatched PIN codes are outside your delivery area."
    newRule={() => ({ prefix: "", label: "", minDays: 2, maxDays: 4, fee: 0 })}
    keyOf={rule => rule.prefix}
    summary={rule => <><p className="font-medium">{rule.label}</p><p className="text-sm text-muted-foreground">{rule.prefix || "All other PIN codes"} · {rule.minDays}–{rule.maxDays} days · {formatMoney(rule.fee)}</p></>}
    fields={(rule, update) => <>
      <label className="space-y-1 text-sm"><span>Zone name</span><Input required maxLength={80} value={rule.label} onChange={e => update({ ...rule, label: e.target.value })} /></label>
      <label className="space-y-1 text-sm"><span>PIN code or prefix</span><Input inputMode="numeric" pattern="[1-9][0-9]{0,5}" maxLength={6} placeholder="e.g. 110 for Delhi" value={rule.prefix} onChange={e => update({ ...rule, prefix: e.target.value })} /></label>
      <label className="space-y-1 text-sm"><span>Minimum days</span><Input type="number" required min={1} max={90} value={rule.minDays} onChange={e => update({ ...rule, minDays: Number(e.target.value) })} /></label>
      <label className="space-y-1 text-sm"><span>Maximum days</span><Input type="number" required min={rule.minDays || 1} max={90} value={rule.maxDays} onChange={e => update({ ...rule, maxDays: Number(e.target.value) })} /></label>
      <label className="space-y-1 text-sm"><span>Delivery fee (₹)</span><Input type="number" required min={0} step="0.01" value={rule.fee} onChange={e => update({ ...rule, fee: Number(e.target.value) })} /></label>
    </>} />;
}

export function OffersPanel() {
  return <RulesPanel<StoreOffer> section="offers" title="Offers"
    description="Set a minimum product subtotal for free delivery or a fixed discount. Checkout applies the eligible offer that saves the customer the most."
    newRule={() => ({ id: crypto.randomUUID(), title: "", minimum: 2000, type: "free_delivery", amount: 0, active: true })}
    keyOf={rule => rule.id}
    summary={rule => <><p className="font-medium">{rule.title}</p><p className="text-sm text-muted-foreground">{rule.active ? "Active" : "Inactive"} · {rule.type === "free_delivery" ? "Free delivery" : `${formatMoney(rule.amount)} off`} at {formatMoney(rule.minimum)}</p></>}
    fields={(rule, update) => <>
      <label className="space-y-1 text-sm"><span>Offer name</span><Input required maxLength={100} value={rule.title} onChange={e => update({ ...rule, title: e.target.value })} /></label>
      <label className="space-y-1 text-sm"><span>Minimum subtotal (₹)</span><Input required type="number" min={0} step="0.01" value={rule.minimum} onChange={e => update({ ...rule, minimum: Number(e.target.value) })} /></label>
      <label className="space-y-1 text-sm"><span>Offer type</span><select className="h-10 w-full rounded-md border bg-background px-3" value={rule.type}
        onChange={e => update({ ...rule, type: e.target.value === "order_discount" ? "order_discount" : "free_delivery" })}>
        <option value="free_delivery">Free delivery</option><option value="order_discount">Fixed order discount</option>
      </select></label>
      {rule.type === "order_discount" && <label className="space-y-1 text-sm"><span>Discount (₹)</span><Input required type="number" min="0.01" step="0.01" value={rule.amount} onChange={e => update({ ...rule, amount: Number(e.target.value) })} /></label>}
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={rule.active} onChange={e => update({ ...rule, active: e.target.checked })} />Offer active</label>
    </>} />;
}
