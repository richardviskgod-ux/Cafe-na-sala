import { pgTable, serial, varchar, timestamp, numeric, integer, text } from "drizzle-orm/pg-core";

export const returnsTable = pgTable("returns", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 255 }).notNull(),
  saleId: integer("sale_id"),
  clientName: varchar("client_name", { length: 255 }).notNull(),
  productName: varchar("product_name", { length: 255 }).notNull(),
  quantity: integer("quantity").notNull().default(1),
  amount: numeric("amount", { precision: 12, scale: 2 }).notNull().default("0"),
  reason: varchar("reason", { length: 500 }).notNull(),
  resolution: varchar("resolution", { length: 500 }).notNull(),
  status: varchar("status", { length: 50 }).default("pending"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type Return = typeof returnsTable.$inferSelect;
