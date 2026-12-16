import { eq } from "drizzle-orm";
import {
  eventRegistrations,
  payments,
  profiles,
  user,
} from "@/backend/db/schema";
import type { Db } from "@/backend/db/types";
import type { Membership } from "@/backend/members/repository";
import { clientConfig } from "@/shared/client-config";
import { stateOfGstin } from "@/shared/gst";
import type { Currency } from "@/shared/money";
import { findPlan } from "@/shared/plans";
import { buildCertificatePdf } from "./certificate";
import { buildReceiptPdf, type ReceiptTax } from "./receipt";

type Payment = typeof payments.$inferSelect;

export const RECEIPT_FILENAME = "SASS-receipt.pdf";
export const CERTIFICATE_FILENAME = "SASS-membership-certificate.pdf";

type TaxedFields = Pick<
  Payment,
  "purpose" | "currency" | "gstMinor" | "taxRegime" | "buyerGstin"
>;

// A payment that carried GST prints as a tax invoice. Members give no address,
// so their place of supply is the society's state; an organisation's is the
// state of its GSTIN; dollar payments are supplied outside India.
export function receiptTaxOf(
  payment: TaxedFields,
  societyGstin: string | null
): ReceiptTax | null {
  if (!payment.taxRegime) return null;

  const inIndia = payment.taxRegime !== "export" && payment.currency === "INR";
  const placeOfSupplyGstin = payment.buyerGstin ?? societyGstin;
  return {
    regime: payment.taxRegime,
    gstMinor: payment.gstMinor,
    sac:
      payment.purpose === "event"
        ? clientConfig.gst.sacEvent
        : clientConfig.gst.sacMembership,
    placeOfSupply: inIndia && placeOfSupplyGstin ? stateOfGstin(placeOfSupplyGstin) : null,
    buyerGstin: payment.buyerGstin,
  };
}

export async function findMemberContact(db: Db, userId: string) {
  const [row] = await db
    .select({
      email: user.email,
      accountName: user.name,
      fullName: profiles.fullName,
      phone: profiles.phone,
    })
    .from(user)
    .leftJoin(profiles, eq(profiles.userId, user.id))
    .where(eq(user.id, userId))
    .limit(1);
  return row ? { ...row, name: row.fullName ?? row.accountName } : null;
}

async function payerOf(db: Db, payment: Payment) {
  if (payment.eventRegistrationId) {
    const [registration] = await db
      .select()
      .from(eventRegistrations)
      .where(eq(eventRegistrations.id, payment.eventRegistrationId))
      .limit(1);
    if (registration) {
      return {
        name: registration.fullName,
        email: registration.email,
        phone: registration.whatsapp,
      };
    }
  }

  const contact = payment.userId
    ? await findMemberContact(db, payment.userId)
    : null;
  return {
    name: payment.organisationName ?? contact?.name ?? "Member",
    email: contact?.email ?? "",
    phone: contact?.phone,
  };
}

export async function receiptPdfFor(db: Db, payment: Payment) {
  return buildReceiptPdf({
    title: payment.taxRegime ? "Tax Invoice" : "Payment Receipt",
    receiptNumber: payment.receiptNumber ?? payment.id,
    paidAt: payment.paidAt ?? payment.createdAt,
    billedTo: await payerOf(db, payment),
    description: payment.description,
    amountMinor: payment.amountMinor,
    chargeMinor: payment.chargeMinor,
    currency: payment.currency as Currency,
    tax: receiptTaxOf(payment, clientConfig.society.gstin),
    paymentReference: payment.razorpayPaymentId ?? payment.razorpayOrderId,
  });
}

export async function certificatePdfFor(db: Db, membership: Membership) {
  const contact = await findMemberContact(db, membership.userId);
  return buildCertificatePdf({
    name: membership.organisationName ?? contact?.name ?? "Member",
    planName: findPlan(membership.planSlug)?.name ?? membership.planSlug,
    memberNumber: membership.memberNumber ?? "",
    issuedAt: membership.startsAt ?? membership.createdAt,
    expiresAt: membership.expiresAt,
  });
}
