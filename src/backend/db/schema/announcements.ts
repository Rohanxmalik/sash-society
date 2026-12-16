import { index, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";
import { user } from "./auth";

export type AnnouncementAudience = "active" | "all";

// An email an admin writes once and sends to many members, in batches.
export const announcements = pgTable("announcements", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  // "active": members with a current membership. "all": every account.
  audience: text("audience").$type<AnnouncementAudience>().notNull(),
  createdBy: text("created_by").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Who has been sent each announcement, so nobody gets the same one twice.
export const announcementDeliveries = pgTable(
  "announcement_deliveries",
  {
    announcementId: text("announcement_id")
      .notNull()
      .references(() => announcements.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    sentAt: timestamp("sent_at").defaultNow().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.announcementId, table.userId] }),
    index("announcement_deliveries_user_idx").on(table.userId),
  ]
);
