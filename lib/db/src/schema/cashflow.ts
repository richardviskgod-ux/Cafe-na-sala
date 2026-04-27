import { pgTable, serial, text, timestamp, numeric } from "drizzle-orm/pg-core";

export const cashFlowTable = pgTable("cash_flow", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull(),
  type: text("type").notNull(), // 'income' | 'expense'
  amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
  description: text("description").notNull(),
  paymentMethod: text("payment_method").notNull().default("Dinheiro"),
  category: text("category").default("Geral"),
  source: text("source"),
  date: timestamp("date").notNull().defaultNow(),
});

export type CashFlow = typeof cashFlowTable.$inferSelect;
