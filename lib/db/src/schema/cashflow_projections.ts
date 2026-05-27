import { pgTable, serial, varchar, timestamp, numeric, boolean, text } from "drizzle-orm/pg-core";

export const cashflowProjectionsTable = pgTable("cashflow_projections", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 255 }).notNull(),
  description: varchar("description", { length: 500 }).notNull(),
  type: varchar("type", { length: 20 }).notNull().default("income"),
  amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
  dueDate: varchar("due_date", { length: 10 }).notNull(),
  category: varchar("category", { length: 100 }).default("Outros"),
  recurring: boolean("recurring").default(false),
  status: varchar("status", { length: 50 }).default("pending"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type CashflowProjection = typeof cashflowProjectionsTable.$inferSelect;
