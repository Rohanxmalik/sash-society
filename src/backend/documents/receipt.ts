import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { clientConfig } from "@/shared/client-config";
import { formatDateIndia } from "@/shared/dates";
import { GST_STATES, taxSplit, type TaxRegime } from "@/shared/gst";
import { formatMoneyPlain, type Currency } from "@/shared/money";
import {
  embedPublicImage,
  GOLD,
  INK,
  MUTED,
  TEAL,
  toPdfText,
  wrapText,
} from "./pdf-helpers";

const A4_PORTRAIT: [number, number] = [595.28, 841.89];
const MARGIN = 50;
const LOGO_SIZE = 56;
const WHITE = rgb(1, 1, 1);

export interface ReceiptData {
  title: string;
  receiptNumber: string;
  paidAt: Date;
  billedTo: { name: string; email: string; phone?: string | null };
  description: string;
  // The total paid, including chargeMinor and any GST.
  amountMinor: number;
  chargeMinor: number;
  currency: Currency;
  paymentReference: string;
  // Set when the payment carried GST, which makes this a tax invoice.
  tax: ReceiptTax | null;
}

export interface ReceiptTax {
  regime: TaxRegime;
  gstMinor: number;
  sac: string;
  // GST state code, or null outside India.
  placeOfSupply: string | null;
  buyerGstin: string | null;
}

export interface ReceiptLine {
  label: string;
  amountMinor: number;
}

type LineData = Pick<ReceiptData, "description" | "amountMinor" | "chargeMinor" | "currency" | "tax">;

// Without GST the charge covers Razorpay's GST too; with it, GST has its own lines.
export const PAYMENT_CHARGE_LABEL = "Payment charges (Razorpay fee and GST)";
const TAXED_PAYMENT_CHARGE_LABEL = "Payment charges (Razorpay fee)";

const gstOf = (data: LineData) => data.tax?.gstMinor ?? 0;
const taxableOf = (data: LineData) => data.amountMinor - gstOf(data);
const ratePercentOf = (data: LineData) =>
  Math.round((gstOf(data) * 100) / taxableOf(data));

function taxLines(data: LineData): ReceiptLine[] {
  if (!data.tax || data.tax.gstMinor === 0) return [];

  const rate = ratePercentOf(data);
  const { cgstMinor, sgstMinor, igstMinor } = taxSplit(data.tax);
  return data.tax.regime === "intra"
    ? [
        { label: `CGST @ ${rate / 2}%`, amountMinor: cgstMinor },
        { label: `SGST @ ${rate / 2}%`, amountMinor: sgstMinor },
      ]
    : [{ label: `IGST @ ${rate}%`, amountMinor: igstMinor }];
}

export function receiptLines(data: LineData): ReceiptLine[] {
  const fee = {
    label: data.description,
    amountMinor: taxableOf(data) - data.chargeMinor,
  };
  const charge =
    data.chargeMinor === 0
      ? []
      : [
          {
            label: data.tax ? TAXED_PAYMENT_CHARGE_LABEL : PAYMENT_CHARGE_LABEL,
            amountMinor: data.chargeMinor,
          },
        ];
  return [fee, ...charge, ...taxLines(data)];
}

function placeOfSupplyLine(tax: ReceiptTax) {
  if (tax.placeOfSupply) {
    return `Place of supply: ${GST_STATES[tax.placeOfSupply] ?? tax.placeOfSupply} (${tax.placeOfSupply}).`;
  }
  return tax.regime === "export"
    ? "Place of supply: outside India. Export of services under LUT without payment of IGST."
    : "Place of supply: outside India.";
}

// The particulars GST requires on a tax invoice, besides the lines above.
export function invoiceDetails(data: LineData): string[] {
  const { tax } = data;
  if (!tax) return [];

  return [
    `SAC ${tax.sac}. Taxable value ${formatMoneyPlain(taxableOf(data), data.currency)}.`,
    ...(tax.buyerGstin ? [`Recipient GSTIN: ${tax.buyerGstin}.`] : []),
    placeOfSupplyLine(tax),
    "Tax payable on reverse charge: No.",
  ];
}

export async function buildReceiptPdf(data: ReceiptData): Promise<Uint8Array> {
  const { society } = clientConfig;
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${data.title} ${data.receiptNumber}`);
  pdf.setAuthor(society.name);

  const page = pdf.addPage(A4_PORTRAIT);
  const [width, height] = A4_PORTRAIT;
  const right = width - MARGIN;
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const text = (
    value: string,
    x: number,
    y: number,
    size = 10,
    font = regular,
    color = INK
  ) => page.drawText(toPdfText(value), { x, y, size, font, color });

  const textRight = (
    value: string,
    edge: number,
    y: number,
    size = 10,
    font = regular,
    color = INK
  ) => {
    const printable = toPdfText(value);
    const x = edge - font.widthOfTextAtSize(printable, size);
    text(printable, x, y, size, font, color);
  };

  let y = height - MARGIN;

  const logo = await embedPublicImage(pdf, "images/logo.png");
  if (logo) {
    page.drawImage(logo, {
      x: MARGIN,
      y: y - LOGO_SIZE,
      width: LOGO_SIZE,
      height: LOGO_SIZE,
    });
  }

  const headerX = MARGIN + LOGO_SIZE + 14;
  text(society.name, headerX, y - 14, 15, bold, TEAL);
  wrapText(society.address, regular, 9, right - headerX).forEach(
    (line, index) => text(line, headerX, y - 30 - index * 12, 9, regular, MUTED)
  );
  y -= 76;
  text(`${society.email}  |  ${society.phone}`, headerX, y + 8, 9, regular, MUTED);
  if (society.gstin) {
    text(`GSTIN: ${society.gstin}`, headerX, y - 4, 9, regular, MUTED);
  }

  y -= 22;
  page.drawRectangle({
    x: MARGIN,
    y,
    width: width - MARGIN * 2,
    height: 2,
    color: GOLD,
  });

  y -= 36;
  text(data.title.toUpperCase(), MARGIN, y, 18, bold, TEAL);
  textRight(`No. ${data.receiptNumber}`, right, y + 2, 10, bold);
  y -= 16;
  textRight(`Date: ${formatDateIndia(data.paidAt)}`, right, y);

  y -= 34;
  text("Received from", MARGIN, y, 9, regular, MUTED);
  y -= 16;
  text(data.billedTo.name, MARGIN, y, 12, bold);
  y -= 15;
  text(data.billedTo.email, MARGIN, y);
  if (data.billedTo.phone) {
    y -= 14;
    text(data.billedTo.phone, MARGIN, y);
  }

  y -= 36;
  page.drawRectangle({
    x: MARGIN,
    y: y - 8,
    width: width - MARGIN * 2,
    height: 26,
    color: TEAL,
  });
  text("Description", MARGIN + 10, y, 10, bold, WHITE);
  textRight("Amount", right - 10, y, 10, bold, WHITE);

  y -= 34;
  receiptLines(data).forEach((line, lineIndex) => {
    if (lineIndex > 0) y -= 8;
    const rows = wrapText(line.label, regular, 11, 340);
    rows.forEach((row, index) => text(row, MARGIN + 10, y - index * 14, 11));
    textRight(formatMoneyPlain(line.amountMinor, data.currency), right - 10, y, 11);
    y -= 14 * rows.length;
  });

  y -= 8;
  page.drawLine({
    start: { x: MARGIN, y },
    end: { x: right, y },
    thickness: 0.5,
    color: MUTED,
  });

  y -= 22;
  text("Total paid", right - 220, y, 12, bold);
  textRight(formatMoneyPlain(data.amountMinor, data.currency), right - 10, y, 12, bold, TEAL);

  y -= 18;
  invoiceDetails(data).forEach((line) => {
    y -= 13;
    text(line, MARGIN, y, 9, regular, INK);
  });

  y -= 26;
  text(`Payment reference: ${data.paymentReference}`, MARGIN, y, 9, regular, MUTED);
  y -= 13;
  text("Paid online through Razorpay.", MARGIN, y, 9, regular, MUTED);

  text(
    "This is a computer-generated document and does not need a signature.",
    MARGIN,
    MARGIN,
    8,
    regular,
    MUTED
  );

  return pdf.save();
}
