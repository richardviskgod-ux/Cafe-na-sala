import { pgTable, serial, varchar, numeric, timestamp } from "drizzle-orm/pg-core";

export const budgetsTable = pgTable("budgets", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 255 }).notNull(),
  category: varchar("category", { length: 100 }).notNull(),
  periodKey: varchar("period_key", { length: 7 }).notNull(),
  budgetAmount: numeric("budget_amount", { precision: 12, scale: 2 }).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export type Budget = typeof budgetsTable.$inferSelect;
