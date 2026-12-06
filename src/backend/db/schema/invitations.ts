import { pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { user } from "./auth";

// Members who have been sent the one-time "your membership is now online"
// email, so nobody gets it twice.
export const memberInvitations = pgTable("member_invitations", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  sentAt: timestamp("sent_at").defaultNow().notNull(),
});
