import { pgTable, serial, varchar, numeric, timestamp } from "drizzle-orm/pg-core";

export const goalsTable = pgTable("goals", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 255 }).notNull(),
  type: varchar("type", { length: 50 }).notNull(),
  period: varchar("period", { length: 20 }).notNull().default("monthly"),
  targetValue: numeric("target_value", { precision: 12, scale: 2 }).notNull(),
  label: varchar("label", { length: 255 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export type Goal = typeof goalsTable.$inferSelect;
