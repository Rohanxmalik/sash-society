ALTER TABLE "profiles" ADD COLUMN "linkedin" text;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "twitter" text;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "scholar" text;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "bio" text;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "research_interests" text;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "show_email" boolean DEFAULT false NOT NULL;