import { pgTable, serial, varchar, integer, text, timestamp } from "drizzle-orm/pg-core";

export const inventoryCountsTable = pgTable("inventory_counts", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 255 }).notNull(),
  countDate: varchar("count_date", { length: 10 }).notNull(),
  status: varchar("status", { length: 20 }).notNull().default("draft"),
  notes: text("notes"),
  itemsJson: text("items_json").notNull().default("[]"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export type InventoryCount = typeof inventoryCountsTable.$inferSelect;
