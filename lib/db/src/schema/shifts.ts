import { pgTable, serial, varchar, numeric, timestamp, text, jsonb } from "drizzle-orm/pg-core";

export const shiftsTable = pgTable("shifts", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 255 }).notNull(),
  operatorName: varchar("operator_name", { length: 255 }),
  openedAt: timestamp("opened_at").defaultNow().notNull(),
  closedAt: timestamp("closed_at"),
  openingBalance: numeric("opening_balance", { precision: 12, scale: 2 }).notNull().default("0"),
  closingBalance: numeric("closing_balance", { precision: 12, scale: 2 }),
  expectedBalance: numeric("expected_balance", { precision: 12, scale: 2 }),
  blindCountBreakdown: jsonb("blind_count_breakdown"),
  totalSales: numeric("total_sales", { precision: 12, scale: 2 }).notNull().default("0"),
  totalExpenses: numeric("total_expenses", { precision: 12, scale: 2 }).notNull().default("0"),
  salesCount: numeric("sales_count", { precision: 6, scale: 0 }).notNull().default("0"),
  notes: text("notes"),
  status: varchar("status", { length: 20 }).notNull().default("open"),
});

export type Shift = typeof shiftsTable.$inferSelect;
