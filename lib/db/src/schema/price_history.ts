import { pgTable, serial, varchar, timestamp, numeric, integer } from "drizzle-orm/pg-core";

export const priceHistoryTable = pgTable("price_history", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 255 }).notNull(),
  productId: integer("product_id").notNull(),
  productName: varchar("product_name", { length: 255 }).notNull(),
  oldPrice: numeric("old_price", { precision: 12, scale: 2 }).notNull(),
  newPrice: numeric("new_price", { precision: 12, scale: 2 }).notNull(),
  oldCost: numeric("old_cost", { precision: 12, scale: 2 }),
  newCost: numeric("new_cost", { precision: 12, scale: 2 }),
  reason: varchar("reason", { length: 500 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type PriceHistory = typeof priceHistoryTable.$inferSelect;
