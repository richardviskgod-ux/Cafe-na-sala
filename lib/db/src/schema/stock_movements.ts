import { pgTable, serial, integer, varchar, numeric, timestamp, text } from "drizzle-orm/pg-core";

export const stockMovementsTable = pgTable("stock_movements", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 255 }).notNull(),
  productId: integer("product_id").notNull(),
  productName: varchar("product_name", { length: 255 }).notNull(),
  type: varchar("type", { length: 20 }).notNull(),
  quantity: integer("quantity").notNull(),
  previousStock: integer("previous_stock").notNull(),
  newStock: integer("new_stock").notNull(),
  costPrice: numeric("cost_price", { precision: 10, scale: 2 }),
  note: text("note"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type StockMovement = typeof stockMovementsTable.$inferSelect;
