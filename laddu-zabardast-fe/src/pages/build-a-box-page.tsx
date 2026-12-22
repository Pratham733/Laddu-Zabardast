import Box from "@mui/material/Box";
import { layoutMedia } from "@/constants/layout";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Package, Search, X } from "lucide-react";
import Image from "next/image";

import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button-new";
import { BoxSweetenerSelect } from "@/components/sweetener-select";
import { useCart } from "@/hooks";
import { LADDU_BOX_SIZES, type LadduBoxSize, type Product, type Sweetener } from "@/models";
import { boxSweetenerPack, boxSweetenerTotals, BOX_SWEETENERS, getLadduBoxPack, ladduPiecePriceLabel, LADDU_BOX_VARIETIES } from "@/lib/laddu-box-pricing";
import { getProducts } from "@/routes/products";

type AvailableLaddu = Product & { id: string };

function searchTerms(text: string): string[] {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase()
    .match(/[\p{L}\p{N}]+/gu) ?? [];
}

export default function BuildABoxPage() {
  const navigate = useNavigate();
  const { addBox, isInitialised } = useCart();
  const [size, setSize] = useState<LadduBoxSize>();
  const [sweetener, setSweetener] = useState<Sweetener>();
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [laddus, setLaddus] = useState<AvailableLaddu[]>([]);
  const [loading, setLoading] = useState(true);
  const [catalogError, setCatalogError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    let active = true;
    getProducts("laddu", "box")
      .then(({ products }) => {
        if (!active) return;
        setLaddus(products.filter((p): p is AvailableLaddu =>
          Boolean(p.id) && p.available === true && !!getLadduBoxPack(p)
        ));
      })
      .catch(() => { if (active) setCatalogError(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const pricedLaddus = laddus.flatMap(laddu => {
    const pack = getLadduBoxPack(laddu, size);
    return pack ? [{ laddu, pack }] : [];
  });
  const requiredVarieties = size ? LADDU_BOX_VARIETIES[size] : 0;
  const piecesPerVariety = requiredVarieties && size ? size / requiredVarieties : 0;
  const selectedLaddus = pricedLaddus.filter(({ laddu }) => selected.includes(laddu.id));
  const { basePrice, prices } = boxSweetenerTotals(selectedLaddus.map(({ laddu, pack }) => ({
    product: laddu, pack, quantity: piecesPerVariety,
  })));
  const choices = BOX_SWEETENERS.filter(choice =>
    (!selectedLaddus.length || prices[choice] !== undefined) &&
    pricedLaddus.filter(({ laddu, pack }) => boxSweetenerPack(laddu, pack, choice)).length >= requiredVarieties
  );
  const total = sweetener ? prices[sweetener] ?? 0 : basePrice;
  const complete = selected.length === requiredVarieties && (!sweetener || prices[sweetener] !== undefined);
  const query = searchTerms(search);
  const matchingLaddus = pricedLaddus.flatMap(({ laddu, pack }) => {
    const keywords = searchTerms([laddu.name, laddu.description, laddu.key, "laddu laddoo"].join(" ")).join(" ");
    if (!query.every(term => keywords.includes(term))) return [];
    const selectedPack = sweetener ? boxSweetenerPack(laddu, pack, sweetener) : pack;
    return selectedPack ? [{ laddu, pack: selectedPack }] : [];
  });

  function toggleVariety(productId: string) {
    setSaveError("");
    setSelected(current => current.includes(productId)
      ? current.filter(id => id !== productId)
      : current.length < requiredVarieties ? [...current, productId] : current);
  }

  const addToCart = async () => {
    if (!size || !complete || saving) return;
    setSaving(true);
    setSaveError("");
    try {
      await addBox({
        size,
        sweetener,
        items: selected.map(productId => ({ productId, quantity: piecesPerVariety })),
      });
      navigate("/cart");
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Could not add the box.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Box sx={{
      width: "100%",
      mx: "auto",
      maxWidth: "48rem",
      px: "1rem",
      py: "1.25rem",
      [layoutMedia.sm]: { paddingLeft: "1.5rem", paddingRight: "1.5rem", paddingTop: "3rem", paddingBottom: "3rem" },
    }}>
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Build your laddu box</h1>
      <fieldset className="mt-6" disabled={saving}>
        <legend className="mb-3 text-base font-semibold">Choose a box size</legend>
        <Box sx={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "0.75rem" }}>
          {LADDU_BOX_SIZES.map((capacity) => (
            <label key={capacity} className="flex min-w-0 cursor-pointer items-center gap-2 rounded-lg border bg-card p-3 text-sm has-[:checked]:border-primary sm:gap-3 sm:p-4 sm:text-base">
              <input
                type="radio"
                name="box-size"
                className="accent-primary"
                checked={capacity === size}
                onChange={() => {
                  setSize(capacity);
                  setSweetener(undefined);
                  setSelected([]);
                  setSaveError("");
                }}
              />
              <Package aria-hidden="true" className="hidden h-5 w-5 shrink-0 text-primary min-[360px]:block" />
              <span>Box of {capacity}</span>
            </label>
          ))}
        </Box>
      </fieldset>

      {size && (
        <section aria-labelledby="choose-laddus" className="mt-8">
          <Box sx={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "baseline",
            justifyContent: "space-between",
            gap: "0.5rem",
            borderBottomWidth: "1px",
            paddingBottom: "0.75rem",
          }}>
            <h2 id="choose-laddus" className="text-xl font-semibold">Choose your laddus</h2>
            <p aria-live="polite" className="text-sm font-medium tabular-nums">{selected.length} of {requiredVarieties} varieties selected</p>
          </Box>
          {loading && <p role="status" className="py-4">Loading laddus…</p>}
          <p className="mt-3 text-sm text-muted-foreground">Choose {requiredVarieties} different varieties. Each adds {piecesPerVariety} pieces.</p>
          {choices.length > 0 && <Box sx={{ my: "0.75rem" }}>
            <BoxSweetenerSelect choices={choices} prices={complete ? prices : undefined} basePrice={basePrice}
              value={sweetener} disabled={saving} onChange={choice => { setSweetener(choice); setSaveError(""); }} />
            <p className="mt-1 text-sm text-muted-foreground">Applies to all varieties in the box.</p>
          </Box>}
          {catalogError && <p role="alert" className="py-4 text-destructive">Could not load laddus. Refresh to try again.</p>}
          {!loading && !catalogError && laddus.length === 0 && <p className="py-4">No boxed laddus are available right now.</p>}
          {!loading && laddus.length > 0 && (
            <Box sx={{ position: "relative", marginTop: "0.75rem", marginBottom: "0.75rem" }}>
              <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                aria-label="Search laddus"
                placeholder="Search laddus"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="pl-9 pr-10 [&::-webkit-search-cancel-button]:hidden"
              />
              {search && (
                <button
                  type="button"
                  aria-label="Clear laddu search"
                  className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground"
                  onClick={() => setSearch("")}
                >
                  <X aria-hidden="true" className="h-4 w-4" />
                </button>
              )}
            </Box>
          )}
          {laddus.length > 0 && matchingLaddus.length === 0 && (
            <p role="status" className="py-4 text-muted-foreground">No available laddus match your search.</p>
          )}
          <ul className="divide-y">
            {matchingLaddus.map(({ laddu, pack }) => (
              <li key={laddu.id} className="flex items-center gap-2 py-3 sm:gap-4">
                {laddu.imageUrl && (
                  <Image src={laddu.imageUrl} alt="" width={52} height={52} className="h-12 w-12 shrink-0 rounded-md object-cover" />
                )}
                <Box sx={{ minWidth: "0px", flex: "1 1 0%" }}>
                  <p className="break-words font-medium">{laddu.name}</p>
                  <p className="text-sm text-muted-foreground">{ladduPiecePriceLabel(pack)}</p>
                </Box>
                <Box sx={{ display: "flex", flexShrink: 0, alignItems: "center", gap: "0.5rem" }}>
                  <Button type="button" variant={selected.includes(laddu.id) ? "default" : "outline"}
                    aria-label={`Select ${laddu.name}`} aria-pressed={selected.includes(laddu.id)}
                    disabled={saving || (!selected.includes(laddu.id) && selected.length >= requiredVarieties)}
                    onClick={() => toggleVariety(laddu.id)}>
                    {selected.includes(laddu.id) ? `${piecesPerVariety} selected` : "Select"}
                  </Button>
                </Box>
              </li>
            ))}
          </ul>
          <Box sx={{
            marginTop: "1rem",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "0.75rem",
            borderTopWidth: "1px",
            paddingTop: "1rem",
          }}>
            <p className="font-semibold tabular-nums">Box total ₹{total.toFixed(2)}</p>
            <Button type="button" disabled={!isInitialised || saving || !complete} onClick={addToCart}>
              {saving ? "Adding box…" : "Add box to cart"}
            </Button>
          </Box>
          {saveError && <p role="alert" className="mt-3 text-sm text-destructive">{saveError}</p>}
        </section>
      )}
    </Box>
  );
}
