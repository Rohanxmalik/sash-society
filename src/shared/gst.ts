import type { Currency } from "./money";
import { withPaymentCharge } from "./payment-charges";

// GST on the society's fees. Off until the society's GSTIN is set in
// client-config.ts. Decisions here should be confirmed by the society's
// accountant; docs/TECHNICAL.md lists them.

export interface GstSettings {
  gstin: string;
  ratePercent: number;
  // Service accounting codes printed on the invoice.
  sacMembership: string;
  sacEvent: string;
  // Dollar payments come from members abroad: an export of services, which a
  // Letter of Undertaking lets the society invoice without IGST.
  exportUnderLut: boolean;
}

// intra: CGST + SGST. inter: IGST. export: zero-rated.
export type TaxRegime = "intra" | "inter" | "export";

export const GST_STATES: Record<string, string> = {
  "01": "Jammu and Kashmir",
  "02": "Himachal Pradesh",
  "03": "Punjab",
  "04": "Chandigarh",
  "05": "Uttarakhand",
  "06": "Haryana",
  "07": "Delhi",
  "08": "Rajasthan",
  "09": "Uttar Pradesh",
  "10": "Bihar",
  "11": "Sikkim",
  "12": "Arunachal Pradesh",
  "13": "Nagaland",
  "14": "Manipur",
  "15": "Mizoram",
  "16": "Tripura",
  "17": "Meghalaya",
  "18": "Assam",
  "19": "West Bengal",
  "20": "Jharkhand",
  "21": "Odisha",
  "22": "Chhattisgarh",
  "23": "Madhya Pradesh",
  "24": "Gujarat",
  "25": "Daman and Diu",
  "26": "Dadra and Nagar Haveli and Daman and Diu",
  "27": "Maharashtra",
  "28": "Andhra Pradesh (before 2014)",
  "29": "Karnataka",
  "30": "Goa",
  "31": "Lakshadweep",
  "32": "Kerala",
  "33": "Tamil Nadu",
  "34": "Puducherry",
  "35": "Andaman and Nicobar Islands",
  "36": "Telangana",
  "37": "Andhra Pradesh",
  "38": "Ladakh",
};

const GSTIN_PATTERN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const GSTIN_CHARACTERS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

// The 15th character is a check digit over the first 14, so a mistyped
// number is caught before it is printed on an invoice.
function gstinCheckDigit(gstin: string) {
  const base = GSTIN_CHARACTERS.length;
  let sum = 0;
  for (let index = 0; index < 14; index += 1) {
    const product = GSTIN_CHARACTERS.indexOf(gstin[index]) * (index % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / base) + (product % base);
  }
  return GSTIN_CHARACTERS[(base - (sum % base)) % base];
}

export const stateOfGstin = (gstin: string) => gstin.slice(0, 2);

export const isValidGstin = (value: string) =>
  GSTIN_PATTERN.test(value) &&
  stateOfGstin(value) in GST_STATES &&
  gstinCheckDigit(value) === value[14];

export interface TaxSplit {
  cgstMinor: number;
  sgstMinor: number;
  igstMinor: number;
}

export interface Price extends TaxSplit {
  feeMinor: number;
  chargeMinor: number;
  taxableMinor: number;
  regime: TaxRegime | null;
  gstMinor: number;
  totalMinor: number;
  // GST state code, or null outside India or without GST.
  placeOfSupply: string | null;
}

const NO_TAX: TaxSplit = { cgstMinor: 0, sgstMinor: 0, igstMinor: 0 };

function regimeFor(
  currency: Currency,
  gst: GstSettings,
  buyerGstin: string | null | undefined
): { regime: TaxRegime; placeOfSupply: string | null } {
  if (currency !== "INR") {
    return { regime: gst.exportUnderLut ? "export" : "inter", placeOfSupply: null };
  }

  // Members give no address, so the place of supply is the society's own
  // state, unless a registered organisation gives its GSTIN.
  const supplierState = stateOfGstin(gst.gstin);
  const placeOfSupply = buyerGstin ? stateOfGstin(buyerGstin) : supplierState;
  return {
    regime: placeOfSupply === supplierState ? "intra" : "inter",
    placeOfSupply,
  };
}

// GST is charged on the fee and the payment charge together, since both are
// paid to the society for the same supply. The society claims back the GST
// on Razorpay's fee, so the charge only needs to cover the 2% itself.
export function priceFor(
  feeMinor: number,
  currency: Currency,
  gst: GstSettings | null,
  buyerGstin?: string | null
): Price {
  const { chargeMinor, totalMinor: taxableMinor } = withPaymentCharge(feeMinor, currency);
  const base = { feeMinor, chargeMinor, taxableMinor };

  if (!gst) {
    return { ...base, ...NO_TAX, regime: null, gstMinor: 0, totalMinor: taxableMinor, placeOfSupply: null };
  }

  const { regime, placeOfSupply } = regimeFor(currency, gst, buyerGstin);
  const half = Math.round((taxableMinor * gst.ratePercent) / 2 / 100);
  const split: TaxSplit =
    regime === "intra"
      ? { cgstMinor: half, sgstMinor: half, igstMinor: 0 }
      : regime === "inter"
        ? { ...NO_TAX, igstMinor: Math.round((taxableMinor * gst.ratePercent) / 100) }
        : NO_TAX;
  const gstMinor = split.cgstMinor + split.sgstMinor + split.igstMinor;

  return { ...base, ...split, regime, gstMinor, totalMinor: taxableMinor + gstMinor, placeOfSupply };
}

export function taxSplit({
  gstMinor,
  regime,
}: {
  gstMinor: number;
  regime: TaxRegime | null;
}): TaxSplit {
  if (regime === "intra") {
    const cgstMinor = Math.floor(gstMinor / 2);
    return { cgstMinor, sgstMinor: gstMinor - cgstMinor, igstMinor: 0 };
  }
  if (regime === "inter") return { ...NO_TAX, igstMinor: gstMinor };
  return NO_TAX;
}

// What a rejected applicant gets back: the fee and the GST on it. The payment
// charge and its GST are kept, as Razorpay keeps its fee.
export function refundableMinor({
  amountMinor,
  chargeMinor,
  gstMinor,
}: {
  amountMinor: number;
  chargeMinor: number;
  gstMinor: number;
}) {
  const taxableMinor = amountMinor - gstMinor;
  const feeMinor = taxableMinor - chargeMinor;
  // The rate charged, read back from the payment so a later change of rate
  // never alters an old refund.
  const ratePercent = taxableMinor ? Math.round((gstMinor * 100) / taxableMinor) : 0;
  return feeMinor + Math.round((feeMinor * ratePercent) / 100);
}
