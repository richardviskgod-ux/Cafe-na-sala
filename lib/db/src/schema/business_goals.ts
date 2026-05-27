import { pgTable, serial, varchar, timestamp, numeric } from "drizzle-orm/pg-core";

export const businessGoalsTable = pgTable("business_goals", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 255 }).notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  description: varchar("description", { length: 500 }),
  category: varchar("category", { length: 100 }).default("Outro"),
  targetValue: numeric("target_value", { precision: 14, scale: 2 }).notNull(),
  currentValue: numeric("current_value", { precision: 14, scale: 2 }).notNull().default("0"),
  unit: varchar("unit", { length: 50 }).default("R$"),
  startDate: varchar("start_date", { length: 10 }).notNull(),
  endDate: varchar("end_date", { length: 10 }).notNull(),
  status: varchar("status", { length: 50 }).default("active"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type BusinessGoal = typeof businessGoalsTable.$inferSelect;
