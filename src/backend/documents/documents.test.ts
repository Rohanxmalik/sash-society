import { PDFDocument } from "pdf-lib";
import { describe, expect, test } from "vitest";
import { buildCertificatePdf } from "./certificate";
import { toPdfText } from "./pdf-helpers";
import { buildReceiptPdf, invoiceDetails, receiptLines } from "./receipt";

const RECEIPT = {
  title: "Payment Receipt",
  receiptNumber: "SASS/R/2026-27/0001",
  paidAt: new Date("2026-11-10T10:00:00Z"),
  billedTo: { name: "Asha Rao", email: "asha@example.org", phone: "+91 98765" },
  description: "Life Membership (India)",
  amountMinor: 1_024_200,
  chargeMinor: 24_200,
  currency: "INR" as const,
  paymentReference: "pay_abc",
  tax: null,
};

// Ordinary Membership with GST: 1,000 + 25 charge = 1,025 taxable, + 184.50.
const INVOICE = {
  ...RECEIPT,
  title: "Tax Invoice",
  description: "Ordinary Membership",
  amountMinor: 120_950,
  chargeMinor: 2_500,
  tax: {
    regime: "intra" as const,
    gstMinor: 18_450,
    sac: "999599",
    placeOfSupply: "27",
    buyerGstin: null,
  },
};

const CERTIFICATE = {
  name: "Prof. Asha Rao",
  planName: "Life Membership (India)",
  memberNumber: "SASS/LM/2026/0001",
  issuedAt: new Date("2026-11-10T10:00:00Z"),
  expiresAt: null,
};

describe("buildReceiptPdf", () => {
  test("produces a one-page A4 document", async () => {
    const pdf = await PDFDocument.load(await buildReceiptPdf(RECEIPT));

    expect(pdf.getPageCount()).toBe(1);
    expect(Math.round(pdf.getPage(0).getWidth())).toBe(595);
    expect(pdf.getTitle()).toBe("Payment Receipt SASS/R/2026-27/0001");
  });

  test("copes with characters the PDF font lacks", async () => {
    await expect(
      buildReceiptPdf({
        ...RECEIPT,
        billedTo: { ...RECEIPT.billedTo, name: "Łukasz Şahin" },
      })
    ).resolves.toBeInstanceOf(Uint8Array);
  });
});

describe("receiptLines", () => {
  test("shows the fee and the payment charge on separate lines", () => {
    expect(receiptLines(RECEIPT)).toEqual([
      { label: "Life Membership (India)", amountMinor: 1_000_000 },
      { label: "Payment charges (Razorpay fee and GST)", amountMinor: 24_200 },
    ]);
  });

  test("shows one line for payments made before there was a charge", () => {
    expect(receiptLines({ ...RECEIPT, amountMinor: 1_000_000, chargeMinor: 0 })).toEqual([
      { label: "Life Membership (India)", amountMinor: 1_000_000 },
    ]);
  });
});

describe("tax invoice", () => {
  test("lists CGST and SGST under the fee and the charge", () => {
    expect(receiptLines(INVOICE)).toEqual([
      { label: "Ordinary Membership", amountMinor: 100_000 },
      { label: "Payment charges (Razorpay fee)", amountMinor: 2_500 },
      { label: "CGST @ 9%", amountMinor: 9_225 },
      { label: "SGST @ 9%", amountMinor: 9_225 },
    ]);
  });

  test("lists IGST for another state", () => {
    const lines = receiptLines({
      ...INVOICE,
      tax: { ...INVOICE.tax, regime: "inter" as const, placeOfSupply: "29" },
    });

    expect(lines.at(-1)).toEqual({ label: "IGST @ 18%", amountMinor: 18_450 });
  });

  test("prints what GST asks an invoice to show", () => {
    expect(invoiceDetails(INVOICE)).toEqual([
      "SAC 999599. Taxable value INR 1,025.00.",
      "Place of supply: Maharashtra (27).",
      "Tax payable on reverse charge: No.",
    ]);
  });

  test("prints a registered buyer's GSTIN", () => {
    const details = invoiceDetails({
      ...INVOICE,
      tax: { ...INVOICE.tax, regime: "inter" as const, placeOfSupply: "29", buyerGstin: "29AABCU9603R1ZJ" },
    });

    expect(details).toContain("Recipient GSTIN: 29AABCU9603R1ZJ.");
    expect(details).toContain("Place of supply: Karnataka (29).");
  });

  test("marks an export under LUT", () => {
    const details = invoiceDetails({
      ...INVOICE,
      currency: "USD" as const,
      amountMinor: 31_200,
      chargeMinor: 1_200,
      tax: { ...INVOICE.tax, regime: "export" as const, gstMinor: 0, placeOfSupply: null },
    });

    expect(details).toContain("Place of supply: outside India. Export of services under LUT without payment of IGST.");
  });

  test("prints nothing extra on a plain receipt", () => {
    expect(invoiceDetails(RECEIPT)).toEqual([]);
  });

  test("builds the PDF", async () => {
    await expect(buildReceiptPdf(INVOICE)).resolves.toBeInstanceOf(Uint8Array);
  });
});

describe("buildCertificatePdf", () => {
  test("produces a one-page A4 landscape document", async () => {
    const pdf = await PDFDocument.load(await buildCertificatePdf(CERTIFICATE));

    expect(pdf.getPageCount()).toBe(1);
    expect(Math.round(pdf.getPage(0).getWidth())).toBe(842);
    expect(pdf.getTitle()).toBe("Certificate of Membership SASS/LM/2026/0001");
  });

  test("still fits a very long name", async () => {
    await expect(
      buildCertificatePdf({ ...CERTIFICATE, name: "A".repeat(120) })
    ).resolves.toBeInstanceOf(Uint8Array);
  });

  test("prints a validity date on plans that expire", async () => {
    await expect(
      buildCertificatePdf({
        ...CERTIFICATE,
        expiresAt: new Date("2027-11-09T23:59:59Z"),
      })
    ).resolves.toBeInstanceOf(Uint8Array);
  });
});

describe("toPdfText", () => {
  test.each([
    ["Asha Rao", "Asha Rao"],
    ["José Müller", "José Müller"],
    ["Łukasz Şahin", "Lukasz Sahin"],
    ["O’Neil", "O'Neil"],
    ["日本", "??"],
  ])("makes %s printable as %s", (input, expected) => {
    expect(toPdfText(input)).toBe(expected);
  });
});
