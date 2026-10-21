import { pgTable, serial, text, timestamp, integer, numeric, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const salesTable = pgTable("sales", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull(),
  clientName: text("client_name").notNull(),
  productName: text("product_name").notNull(),
  paymentMethod: text("payment_method").notNull(),
  quantity: integer("quantity").notNull().default(1),
  installments: integer("installments").notNull().default(1),
  totalValue: numeric("total_value", { precision: 10, scale: 2 }).notNull().default("0"),
  installmentValue: numeric("installment_value", { precision: 10, scale: 2 }).notNull().default("0"),
  notes: text("notes"),
  source: text("source"),
  productId: integer("product_id"),
  clientId: integer("client_id"),
  cashEntryId: integer("cash_entry_id"),
  cancelledAt: timestamp("cancelled_at"),
  requestId: text("request_id"),
  requestHash: text("request_hash"),
  date: timestamp("date").notNull().defaultNow(),
}, (table) => [uniqueIndex("sales_user_request_unique").on(table.userId, table.requestId)]);

export const insertSaleSchema = createInsertSchema(salesTable).omit({ id: true, date: true });
export type InsertSale = z.infer<typeof insertSaleSchema>;
export type Sale = typeof salesTable.$inferSelect;
