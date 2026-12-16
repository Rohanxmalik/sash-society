import { z } from "zod";
import { isValidGstin } from "@/shared/gst";
import { optionalText } from "./fields";

const gstin = z.preprocess(
  (value) => (typeof value === "string" ? value.trim().toUpperCase() || undefined : value),
  z.string().refine(isValidGstin, { error: "Please check the GSTIN." }).optional()
);

export const membershipCheckoutSchema = z.object({
  planSlug: z.string().min(1),
  declarationAccepted: z.literal(true, {
    error: "Please confirm that you meet the eligibility conditions",
  }),
  organisationName: optionalText(),
  // Only for organisation plans, so a registered body can claim input tax credit.
  buyerGstin: gstin,
});

export type MembershipCheckoutInput = z.infer<typeof membershipCheckoutSchema>;
