import { checkoutRows } from "@/shared/checkout-summary";
import type { GstSettings, Price } from "@/shared/gst";
import { formatMoney, type Currency } from "@/shared/money";

export function PriceSummary({
  price,
  currency,
  feeLabel,
  gst,
}: {
  price: Price;
  currency: Currency;
  feeLabel: string;
  gst: GstSettings | null;
}) {
  const money = (amountMinor: number) => formatMoney(amountMinor, currency);
  const rows = checkoutRows(price, feeLabel, gst?.ratePercent ?? 0);

  return (
    <div>
      <dl className="space-y-1.5 text-sm text-ink-light">
        {rows.map((row) => (
          <div key={row.label} className="flex justify-between gap-4">
            <dt>{row.label}</dt>
            <dd>{money(row.amountMinor)}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-4 border-t border-ink/10 pt-1.5 text-base font-black text-brand-dark-teal">
          <dt>Total</dt>
          <dd>{money(price.totalMinor)}</dd>
        </div>
      </dl>
      <p className="mt-2 text-xs text-ink-muted">
        {price.gstMinor > 0
          ? "Payment charges cover Razorpay's fee, so the society receives your full fee. GST is charged on the fee and the charges, and the receipt is a GST tax invoice. Payment charges are not refundable."
          : "Payment charges cover Razorpay's fee and GST, so the society receives your full fee. They are not refundable."}
      </p>
    </div>
  );
}
