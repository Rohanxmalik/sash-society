import type { Db } from "@/backend/db/types";
import type { SendEmail } from "@/backend/email/sender";
import type { GstSettings } from "@/shared/gst";
import type { Gateway } from "./gateway";

export interface PaymentDeps {
  db: Db;
  gateway: Gateway;
  sendEmail: SendEmail;
  baseURL: string;
  // Null while the society is not GST-registered.
  gst: GstSettings | null;
  now: () => Date;
}
