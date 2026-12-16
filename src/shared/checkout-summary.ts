import { priceFor, type GstSettings, type Price } from "./gst";
import type { Currency } from "./money";
import { paymentChargeLabel } from "./payment-charges";

export interface CheckoutRow {
  label: string;
  amountMinor: number;
}

// What the member sees above the Pay button. The total is price.totalMinor.
export function checkoutRows(
  price: Price,
  feeLabel: string,
  gstRatePercent: number
): CheckoutRow[] {
  return [
    { label: feeLabel, amountMinor: price.feeMinor },
    { label: "Payment charges", amountMinor: price.chargeMinor },
    ...(price.gstMinor > 0
      ? [{ label: `GST (${gstRatePercent}%)`, amountMinor: price.gstMinor }]
      : []),
  ];
}

// Shown under a price, so nobody meets the extras for the first time at checkout.
export function priceExtrasLabel(
  feeMinor: number,
  currency: Currency,
  gst: GstSettings | null
) {
  const charge = paymentChargeLabel(feeMinor, currency);
  return gst && priceFor(feeMinor, currency, gst).gstMinor > 0
    ? `${charge} and ${gst.ratePercent}% GST`
    : charge;
}
