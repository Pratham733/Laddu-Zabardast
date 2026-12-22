import { SWEETENERS, type Product, type Sweetener, type SweetenerPrices } from "@/models/product";
import type { CartItem } from "@/models/cart";
import { BOX_SWEETENERS } from "@/lib/laddu-box-pricing";
import { sweetenerLabel, sweetenerOptions } from "@/lib/sweeteners";
import { formatMoney } from "@/lib/store-display";

const selectClassName = "mt-1 h-11 w-full rounded-lg border border-input bg-background px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function priceAdjustment(addOn: number) {
  if (addOn > 0) return ` + ${formatMoney(addOn)}`;
  if (addOn < 0) return ` − ${formatMoney(-addOn)}`;
  return " (included)";
}

interface Props {
  product: Product;
  value?: Sweetener;
  unavailable?: boolean;
  disabled?: boolean;
  onChange: (value: Sweetener) => void;
}

export function SweetenerSelect({ product, value, unavailable, disabled, onChange }: Props) {
  const options = sweetenerOptions(product);
  if (!options.length && !unavailable) return null;
  return <label className="block min-w-0 max-w-xs text-sm font-medium">
    <span>Sweetener</span>
    <select aria-label={`Sweetener for ${product.name}`} value={value ?? options[0]?.value} disabled={disabled}
      className={selectClassName}
      onChange={event => onChange(event.target.value as Sweetener)}>
      {unavailable && <option value={value} disabled>{sweetenerLabel(value) ?? "Selected option"} (unavailable)</option>}
      {options.map(option => <option key={option.value} value={option.value}>
        {option.label}{priceAdjustment(option.addOn)}
      </option>)}
    </select>
  </label>;
}

interface BoxSweetenerProps {
  choices: Sweetener[];
  prices?: SweetenerPrices;
  basePrice?: number;
  value?: Sweetener;
  unavailable?: boolean;
  disabled?: boolean;
  onChange: (value?: Sweetener) => void;
}

export function BoxSweetenerSelect({ choices, prices, basePrice, value, unavailable, disabled, onChange }: BoxSweetenerProps) {
  if (!choices.length && !unavailable) return null;
  return <label className="block min-w-0 max-w-xs text-sm font-medium">
    <span>Box sweetener</span>
    <select value={value ?? ""} disabled={disabled} className={selectClassName}
      onChange={event => onChange(choices.find(choice => choice === event.target.value))}>
      <option value="">Default for each variety</option>
      {unavailable && value && <option value={value} disabled>{SWEETENERS[value]} (unavailable)</option>}
      {choices.map(choice => {
        const price = prices?.[choice];
        return <option key={choice} value={choice}>
          {SWEETENERS[choice]}{price !== undefined && basePrice !== undefined ? priceAdjustment(price - basePrice) : ""}
        </option>;
      })}
    </select>
  </label>;
}

export function CartSweetenerSelect({ item, disabled, onChange }: {
  item: CartItem;
  disabled?: boolean;
  onChange: (value?: Sweetener) => void;
}) {
  if (!item.box) return <SweetenerSelect product={item} value={item.sweetener} unavailable={item.sweetenerUnavailable}
    disabled={disabled || item.packUnavailable} onChange={onChange} />;
  return <BoxSweetenerSelect choices={BOX_SWEETENERS.filter(choice => item.sweetenerPrices?.[choice] !== undefined)}
    prices={item.sweetenerPrices} basePrice={item.boxBasePrice} value={item.box.sweetener}
    unavailable={item.sweetenerUnavailable} disabled={disabled} onChange={onChange} />;
}
