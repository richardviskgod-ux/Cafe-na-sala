import { pgTable, serial, varchar, timestamp, integer, boolean, jsonb, text } from "drizzle-orm/pg-core";

export const trainingsTable = pgTable("trainings", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 255 }).notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  description: text("description"),
  category: varchar("category", { length: 100 }).default("Outro"),
  durationMinutes: integer("duration_minutes").default(30),
  mandatory: boolean("mandatory").default(false),
  status: varchar("status", { length: 50 }).default("active"),
  completedBy: jsonb("completed_by").notNull().default([]),
  totalEmployees: integer("total_employees").default(0),
  link: varchar("link", { length: 500 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type Training = typeof trainingsTable.$inferSelect;
