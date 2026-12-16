import { formatMoney, type Currency } from "./money";

// The member pays exactly what Razorpay keeps, so the society receives exactly
// the fee. Website payments on this account cost Razorpay's standard rate: 2%
// for Indian methods (a past INR 10,000 website order by UPI cost INR 200 + INR
// 36 GST) and 3% for international cards, plus 18% GST on that fee, which the
// society cannot claim back as it is not GST-registered. If Razorpay's rates
// change, change them here.
export const RAZORPAY_FEE_BASIS_POINTS: Record<Currency, number> = { INR: 200, USD: 300 };
const GST_PERCENT = 18;
const BASIS_POINTS = 10_000;

const ceilDiv = (numerator: number, denominator: number) =>
  Math.floor((numerator + denominator - 1) / denominator);

export const PAYMENT_CHARGE_PERCENT: Record<Currency, number> = {
  INR: (RAZORPAY_FEE_BASIS_POINTS.INR * (100 + GST_PERCENT)) / 10_000,
  USD: (RAZORPAY_FEE_BASIS_POINTS.USD * (100 + GST_PERCENT)) / 10_000,
};

// What Razorpay keeps from a payment: its fee and the GST on that fee. Its own
// rounding is not documented, so both are rounded up to the paisa or cent;
// the society is then never short, and the member pays at most a paisa or
// two more than Razorpay keeps.
export function razorpayCut(totalMinor: number, currency: Currency) {
  const feeMinor = ceilDiv(totalMinor * RAZORPAY_FEE_BASIS_POINTS[currency], BASIS_POINTS);
  return feeMinor + ceilDiv(feeMinor * GST_PERCENT, 100);
}

export interface ChargedAmount {
  feeMinor: number;
  chargeMinor: number;
  totalMinor: number;
}

// The smallest total that still leaves the whole fee after Razorpay's cut. It
// starts from an estimate just below that and steps up a paisa at a time.
export function withPaymentCharge(
  feeMinor: number,
  currency: Currency
): ChargedAmount {
  const keptPerHundredThousand =
    BASIS_POINTS * 10 - (RAZORPAY_FEE_BASIS_POINTS[currency] * (100 + GST_PERCENT)) / 10;
  let totalMinor = Math.floor((feeMinor * BASIS_POINTS * 10) / keptPerHundredThousand);
  while (totalMinor - razorpayCut(totalMinor, currency) < feeMinor) totalMinor += 1;

  return { feeMinor, chargeMinor: totalMinor - feeMinor, totalMinor };
}

// Shown under a plan's price, so nobody meets the charge for the first time at checkout.
export const paymentChargeLabel = (feeMinor: number, currency: Currency) =>
  `+ ${formatMoney(withPaymentCharge(feeMinor, currency).chargeMinor, currency)} payment charges`;
