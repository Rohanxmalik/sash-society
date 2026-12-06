import { pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { user } from "./auth";

// Ties a person on the committee pages to their member account, so their cards
// show the name, photo, designation and institution from their own profile.
export const committeeLinks = pgTable("committee_links", {
  // A person id from the committee lists in src/shared/committees.
  personId: text("person_id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  linkedAt: timestamp("linked_at").defaultNow().notNull(),
});
