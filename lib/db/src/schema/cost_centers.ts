import { pgTable, serial, varchar, numeric, text, timestamp } from "drizzle-orm/pg-core";

export const costCentersTable = pgTable("cost_centers", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 255 }).notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  description: text("description"),
  budget: numeric("budget", { precision: 12, scale: 2 }),
  color: varchar("color", { length: 20 }).default("#6d28d9"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type CostCenter = typeof costCentersTable.$inferSelect;
