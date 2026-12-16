import { describe, expect, test } from "vitest";
import { checkoutRows, priceExtrasLabel } from "./checkout-summary";
import { priceFor, type GstSettings } from "./gst";

const GST: GstSettings = {
  gstin: "27AAPFU0939F1ZV",
  ratePercent: 18,
  sacMembership: "999599",
  sacEvent: "998596",
  exportUnderLut: true,
};

describe("checkoutRows", () => {
  test("shows the fee and the charge without GST", () => {
    expect(checkoutRows(priceFor(50_000, "INR", null), "Membership fee", GST.ratePercent)).toEqual([
      { label: "Membership fee", amountMinor: 50_000 },
      { label: "Payment charges", amountMinor: 1_210 },
    ]);
  });

  test("adds a GST row once the society charges GST", () => {
    expect(checkoutRows(priceFor(50_000, "INR", GST), "Membership fee", GST.ratePercent)).toEqual([
      { label: "Membership fee", amountMinor: 50_000 },
      { label: "Payment charges", amountMinor: 1_210 },
      { label: "GST (18%)", amountMinor: 9_218 },
    ]);
  });

  test("leaves GST out of an export", () => {
    expect(checkoutRows(priceFor(30_000, "USD", GST), "Membership fee", GST.ratePercent)).toHaveLength(2);
  });
});

describe("priceExtrasLabel", () => {
  test("names the payment charge", () => {
    expect(priceExtrasLabel(50_000, "INR", null)).toBe("+ ₹12.10 payment charges");
  });

  test("mentions GST once the society charges it", () => {
    expect(priceExtrasLabel(50_000, "INR", GST)).toBe("+ ₹12.10 payment charges and 18% GST");
  });

  test("does not mention GST on an export", () => {
    expect(priceExtrasLabel(30_000, "USD", GST)).toBe("+ $11.03 payment charges");
  });
});
