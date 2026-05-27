import { pgTable, serial, varchar, numeric, timestamp } from "drizzle-orm/pg-core";

export const financialGoalsTable = pgTable("financial_goals", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 255 }).notNull(),
  category: varchar("category", { length: 50 }).notNull(),
  periodKey: varchar("period_key", { length: 7 }).notNull(),
  targetAmount: numeric("target_amount", { precision: 12, scale: 2 }).notNull(),
  label: varchar("label", { length: 100 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type FinancialGoal = typeof financialGoalsTable.$inferSelect;
