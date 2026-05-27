import { pgTable, serial, varchar, numeric, timestamp, text, boolean } from "drizzle-orm/pg-core";

export const expensesTable = pgTable("expenses", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 255 }).notNull(),
  category: varchar("category", { length: 100 }).notNull(),
  description: varchar("description", { length: 255 }).notNull(),
  amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
  date: varchar("date", { length: 10 }).notNull(),
  paymentMethod: varchar("payment_method", { length: 50 }),
  supplierId: varchar("supplier_id", { length: 20 }),
  supplierName: varchar("supplier_name", { length: 255 }),
  notes: text("notes"),
  recurring: boolean("recurring").notNull().default(false),
  recurringCycle: varchar("recurring_cycle", { length: 20 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type Expense = typeof expensesTable.$inferSelect;
