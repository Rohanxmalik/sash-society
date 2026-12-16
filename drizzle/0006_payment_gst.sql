ALTER TABLE "payments" ADD COLUMN "gst_minor" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "tax_regime" text;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "buyer_gstin" text;