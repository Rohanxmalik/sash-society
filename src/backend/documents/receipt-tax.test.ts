import { describe, expect, test } from "vitest";
import { receiptTaxOf } from "./load";

const SOCIETY_GSTIN = "27AAPFU0939F1ZV";
const payment = {
  purpose: "membership" as const,
  currency: "INR",
  gstMinor: 18_450,
  taxRegime: "intra" as const,
  buyerGstin: null as string | null,
};

describe("receiptTaxOf", () => {
  test("is nothing for a payment that carried no GST", () => {
    expect(receiptTaxOf({ ...payment, taxRegime: null, gstMinor: 0 }, SOCIETY_GSTIN)).toBeNull();
  });

  test("places a member's supply in the society's state", () => {
    expect(receiptTaxOf(payment, SOCIETY_GSTIN)).toEqual({
      regime: "intra",
      gstMinor: 18_450,
      sac: "999599",
      placeOfSupply: "27",
      buyerGstin: null,
    });
  });

  test("places an organisation's supply in its own state", () => {
    const tax = receiptTaxOf(
      { ...payment, taxRegime: "inter", buyerGstin: "29AABCU9603R1ZJ" },
      SOCIETY_GSTIN
    );

    expect(tax).toMatchObject({ placeOfSupply: "29", buyerGstin: "29AABCU9603R1ZJ" });
  });

  test("uses the events code for a registration", () => {
    expect(receiptTaxOf({ ...payment, purpose: "event" }, SOCIETY_GSTIN)?.sac).toBe("998596");
  });

  test("has no Indian place of supply for an export", () => {
    const tax = receiptTaxOf(
      { ...payment, currency: "USD", taxRegime: "export", gstMinor: 0 },
      SOCIETY_GSTIN
    );

    expect(tax?.placeOfSupply).toBeNull();
  });
});
