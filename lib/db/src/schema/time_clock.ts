import { pgTable, serial, varchar, timestamp, text, integer } from "drizzle-orm/pg-core";

export const timeClockTable = pgTable("time_clock", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 255 }).notNull(),
  employeeId: integer("employee_id").notNull(),
  employeeName: varchar("employee_name", { length: 255 }).notNull(),
  clockIn: timestamp("clock_in").notNull(),
  clockOut: timestamp("clock_out"),
  breakMinutes: integer("break_minutes").default(0),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type TimeClock = typeof timeClockTable.$inferSelect;
