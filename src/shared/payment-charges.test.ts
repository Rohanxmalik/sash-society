import { describe, expect, test } from "vitest";
import { membershipPlans } from "./plans";
import type { Currency } from "./money";
import {
  PAYMENT_CHARGE_PERCENT,
  paymentChargeLabel,
  razorpayCut,
  withPaymentCharge,
} from "./payment-charges";

// Website payments on this account cost Razorpay's standard rate: a past
// website order of INR 10,000 by UPI had a fee of INR 200.00 + INR 36.00 GST.
describe("razorpayCut", () => {
  test("matches what Razorpay took on a past website payment", () => {
    expect(razorpayCut(1_000_000, "INR")).toBe(23_600);
  });

  test("rounds the fee and its GST up to the paisa, so the society is never short", () => {
    // 2% of INR 512.10 = 10.242 -> 10.25; 18% of that = 1.845 -> 1.85.
    expect(razorpayCut(51_210, "INR")).toBe(1_025 + 185);
  });
});

describe("withPaymentCharge", () => {
  test.each([
    // [fee, total] worked out by hand from razorpayCut.
    [100_000, 102_418],
    [50_000, 51_210],
  ])("charges INR %i as exactly %i paise", (fee, total) => {
    expect(withPaymentCharge(fee, "INR")).toEqual({
      feeMinor: fee,
      chargeMinor: total - fee,
      totalMinor: total,
    });
  });

  const plans = membershipPlans.map((plan) => [plan.slug, plan.amountMinor, plan.currency] as const);
  const keeps = (totalMinor: number, currency: Currency) =>
    totalMinor - razorpayCut(totalMinor, currency);

  test.each(plans)("the society keeps the whole %s fee", (_slug, fee, currency) => {
    const { totalMinor } = withPaymentCharge(fee, currency);

    expect(keeps(totalMinor, currency)).toBeGreaterThanOrEqual(fee);
  });

  test.each(plans)("the %s member pays not a paisa more than needed", (_slug, fee, currency) => {
    const { totalMinor } = withPaymentCharge(fee, currency);

    expect(keeps(totalMinor - 1, currency)).toBeLessThan(fee);
  });

  test("holds for any amount, not only today's prices", () => {
    for (let fee = 100; fee <= 2_000_000; fee += 9_973) {
      for (const currency of ["INR", "USD"] as const) {
        const { totalMinor } = withPaymentCharge(fee, currency);
        expect(keeps(totalMinor, currency)).toBeGreaterThanOrEqual(fee);
        expect(keeps(totalMinor - 1, currency)).toBeLessThan(fee);
      }
    }
  });

  test("states the rate shown to members", () => {
    expect(PAYMENT_CHARGE_PERCENT).toEqual({ INR: 2.36, USD: 3.54 });
  });
});

describe("paymentChargeLabel", () => {
  test("names the charge in the plan's currency, to the paisa", () => {
    expect(paymentChargeLabel(50_000, "INR")).toBe("+ ₹12.10 payment charges");
  });
});
