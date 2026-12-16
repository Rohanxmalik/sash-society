import { describe, expect, test } from "vitest";
import {
  GST_STATES,
  isValidGstin,
  priceFor,
  refundableMinor,
  taxSplit,
  type GstSettings,
} from "./gst";
import { membershipPlans } from "./plans";

// A valid Maharashtra GSTIN, used as the society's in these tests.
const GST: GstSettings = {
  gstin: "27AAPFU0939F1ZV",
  ratePercent: 18,
  sacMembership: "999599",
  sacEvent: "998596",
  exportUnderLut: true,
};
const KARNATAKA_BUYER = "29AABCU9603R1ZJ";
const MAHARASHTRA_BUYER = "27AAACR5055K1Z7";

describe("isValidGstin", () => {
  test.each(["27AAPFU0939F1ZV", "29AABCU9603R1ZJ", "24AAACC1206D1ZM"])(
    "accepts %s",
    (gstin) => {
      expect(isValidGstin(gstin)).toBe(true);
    }
  );

  test.each([
    ["a mistyped character", "27AAPFU0939F1ZW"],
    ["the wrong length", "27AAPFU0939F1Z"],
    ["an unknown state", "99AAPFU0939F1ZV"],
    ["lower case", "27aapfu0939f1zv"],
    ["nothing", ""],
  ])("refuses %s", (_reason, gstin) => {
    expect(isValidGstin(gstin)).toBe(false);
  });
});

describe("priceFor", () => {
  test("adds only the payment charge while the society has no GSTIN", () => {
    expect(priceFor(100_000, "INR", null)).toMatchObject({
      feeMinor: 100_000,
      chargeMinor: 2_418,
      taxableMinor: 102_418,
      regime: null,
      gstMinor: 0,
      totalMinor: 102_418,
    });
  });

  test("charges CGST and SGST on the fee and the charge for a member with no GSTIN", () => {
    // No address on record, so the place of supply is the society's own state.
    expect(priceFor(100_000, "INR", GST)).toEqual({
      feeMinor: 100_000,
      chargeMinor: 2_418,
      taxableMinor: 102_418,
      regime: "intra",
      cgstMinor: 9_218,
      sgstMinor: 9_218,
      igstMinor: 0,
      gstMinor: 18_436,
      totalMinor: 120_854,
      placeOfSupply: "27",
    });
  });

  test("keeps paise in the tax", () => {
    expect(priceFor(50_000, "INR", GST)).toMatchObject({
      taxableMinor: 51_210,
      gstMinor: 9_218,
      totalMinor: 60_428,
    });
  });

  test("charges IGST to an organisation registered in another state", () => {
    expect(priceFor(100_000, "INR", GST, KARNATAKA_BUYER)).toMatchObject({
      regime: "inter",
      cgstMinor: 0,
      sgstMinor: 0,
      igstMinor: 18_435,
      totalMinor: 120_853,
      placeOfSupply: "29",
    });
  });

  test("charges CGST and SGST to an organisation registered in Maharashtra", () => {
    expect(priceFor(100_000, "INR", GST, MAHARASHTRA_BUYER)).toMatchObject({
      regime: "intra",
      placeOfSupply: "27",
    });
  });

  test("charges no GST on dollar payments from abroad under a LUT", () => {
    expect(priceFor(30_000, "USD", GST)).toMatchObject({
      regime: "export",
      gstMinor: 0,
      totalMinor: 31_103,
      placeOfSupply: null,
    });
  });

  test("charges IGST on dollar payments when there is no LUT", () => {
    expect(priceFor(30_000, "USD", { ...GST, exportUnderLut: false })).toMatchObject({
      regime: "inter",
      igstMinor: 5_599,
      totalMinor: 36_702,
      placeOfSupply: null,
    });
  });

  test.each(
    membershipPlans
      .filter((plan) => plan.currency === "INR")
      .map((plan) => [plan.slug, plan.amountMinor] as const)
  )(
    "the society keeps the full %s fee after GST and Razorpay's 2%",
    (_slug, fee) => {
      // Razorpay's own GST is claimed back as input tax credit.
      const { taxableMinor, totalMinor } = priceFor(fee, "INR", GST);

      expect(taxableMinor - Math.round(totalMinor * 0.02)).toBeGreaterThanOrEqual(fee);
    }
  );
});

describe("refundableMinor", () => {
  test("is the fee and the GST on it, keeping the charge and its GST", () => {
    const { totalMinor, chargeMinor, gstMinor } = priceFor(100_000, "INR", GST);

    // INR 1,000 + 18% = INR 1,180 back; INR 28.54 kept.
    expect(refundableMinor({ amountMinor: totalMinor, chargeMinor, gstMinor })).toBe(118_000);
  });

  test("is just the fee when no GST was charged", () => {
    expect(
      refundableMinor({ amountMinor: 102_418, chargeMinor: 2_418, gstMinor: 0 })
    ).toBe(100_000);
  });
});

describe("taxSplit", () => {
  test("halves GST into CGST and SGST within the state", () => {
    expect(taxSplit({ gstMinor: 18_450, regime: "intra" })).toEqual({
      cgstMinor: 9_225,
      sgstMinor: 9_225,
      igstMinor: 0,
    });
  });

  test("puts it all in IGST between states", () => {
    expect(taxSplit({ gstMinor: 18_450, regime: "inter" })).toEqual({
      cgstMinor: 0,
      sgstMinor: 0,
      igstMinor: 18_450,
    });
  });
});

test("names the society's state for the invoice", () => {
  expect(GST_STATES["27"]).toBe("Maharashtra");
});
