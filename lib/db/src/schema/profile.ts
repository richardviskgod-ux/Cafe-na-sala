import { pgTable, varchar, text, integer, timestamp } from "drizzle-orm/pg-core";

export const profileTable = pgTable("profiles", {
  userId: varchar("user_id").primaryKey(),
  displayName: text("display_name"),
  avatarUrl: text("avatar_url"),
  points: integer("points").default(0).notNull(),
  memberSince: timestamp("member_since").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export type Profile = typeof profileTable.$inferSelect;
