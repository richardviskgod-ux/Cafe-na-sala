import { pgTable, serial, text, timestamp, numeric, uniqueIndex } from "drizzle-orm/pg-core";

export const cashFlowTable = pgTable("cash_flow", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull(),
  type: text("type").notNull(), // 'income' | 'expense'
  amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
  description: text("description").notNull(),
  paymentMethod: text("payment_method").notNull().default("Dinheiro"),
  category: text("category").default("Geral"),
  source: text("source"),
  operationKey: text("operation_key"),
  date: timestamp("date").notNull().defaultNow(),
}, (table) => [uniqueIndex("cash_flow_user_operation_unique").on(table.userId, table.operationKey)]);

export type CashFlow = typeof cashFlowTable.$inferSelect;
