import { pgTable, serial, varchar, timestamp, numeric, integer, text } from "drizzle-orm/pg-core";

export const loyaltyTable = pgTable("loyalty", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 255 }).notNull(),
  clientId: integer("client_id"),
  clientName: varchar("client_name", { length: 255 }).notNull(),
  points: integer("points").notNull().default(0),
  totalSpent: numeric("total_spent", { precision: 12, scale: 2 }).default("0"),
  tier: varchar("tier", { length: 50 }).default("bronze"),
  joinDate: varchar("join_date", { length: 10 }).notNull(),
  lastActivity: varchar("last_activity", { length: 10 }),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type LoyaltyRecord = typeof loyaltyTable.$inferSelect;
