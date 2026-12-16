export type InvoiceTax = { hsn: string; gstRate: number };

// The seller named on the invoice is registered in Uttar Pradesh.
const sellerState = "09";
const ladduTax: InvoiceTax = { hsn: "21069099", gstRate: 5 };

const stateNames: Record<string, string> = {
  "01": "Jammu and Kashmir", "02": "Himachal Pradesh", "03": "Punjab", "04": "Chandigarh",
  "05": "Uttarakhand", "06": "Haryana", "07": "Delhi", "08": "Rajasthan", "09": "Uttar Pradesh",
  "10": "Bihar", "11": "Sikkim", "12": "Arunachal Pradesh", "13": "Nagaland", "14": "Manipur",
  "15": "Mizoram", "16": "Tripura", "17": "Meghalaya", "18": "Assam", "19": "West Bengal",
  "20": "Jharkhand", "21": "Odisha", "22": "Chhattisgarh", "23": "Madhya Pradesh", "24": "Gujarat",
  "26": "Dadra and Nagar Haveli and Daman and Diu", "27": "Maharashtra", "29": "Karnataka", "30": "Goa",
  "31": "Lakshadweep", "32": "Kerala", "33": "Tamil Nadu", "34": "Puducherry",
  "35": "Andaman and Nicobar Islands", "36": "Telangana", "37": "Andhra Pradesh", "38": "Ladakh",
};
const aliases: Record<string, string> = {
  up: "09", hp: "02", uk: "05", uttaranchal: "05", newdelhi: "07", nctofdelhi: "07", nctdelhi: "07",
  rj: "08", wb: "19", orissa: "21", od: "21", cg: "22", mp: "23", gj: "24", mh: "27", ka: "29",
  kl: "32", tn: "33", pondicherry: "34", ts: "36", tg: "36", ap: "37", jk: "01",
};

const stateKey = (value: string) => value.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, "");

export function gstStateName(code: string): string {
  return stateNames[code];
}

export function gstStateCode(state = ""): string | undefined {
  const key = stateKey(state);
  if (Object.hasOwn(aliases, key)) return aliases[key];
  for (const [code, name] of Object.entries(stateNames)) {
    const canonical = stateKey(name);
    if ([code, canonical, code + canonical, canonical + code].includes(key)) return code;
  }
}

export function invoiceTaxForProduct(configured?: InvoiceTax | null, category?: string): InvoiceTax | undefined {
  return configured ?? (category === "laddu" ? ladduTax : undefined);
}

export function calculateCheckoutGST(
  items: readonly { price: number; quantity: number; invoiceTax?: InvoiceTax | null; category?: string }[],
  stateCode: string,
  deliveryFee: number,
  discount: number,
) {
  const lines = items.map(item => ({
    base: Math.round(item.price * 100) * item.quantity,
    rate: invoiceTaxForProduct(item.invoiceTax, item.category)?.gstRate ?? 0,
  }));
  const subtotal = lines.reduce((sum, line) => sum + line.base, 0);
  const adjustment = Math.round(deliveryFee * 100) - Math.round(discount * 100);
  const local = stateCode === sellerState;
  let cumulative = 0;
  let allocated = 0;
  let tax = 0;
  for (const line of lines) {
    cumulative += line.base;
    const share = subtotal > 0
      ? Math.sign(adjustment) * Math.round(Math.abs(adjustment) * cumulative / subtotal)
      : 0;
    const taxable = line.base + share - allocated;
    allocated = share;
    const basisPoints = Math.round(line.rate * 100);
    tax += local ? Math.round(taxable * basisPoints / 20_000) : Math.round(taxable * basisPoints / 10_000);
  }
  const gstPaise = local ? tax * 2 : tax;
  return {
    gstPaise,
    igstPaise: local ? 0 : tax,
    cgstPaise: local ? tax : 0,
    sgstPaise: local ? tax : 0,
    totalPaise: subtotal + adjustment + gstPaise,
  };
}
