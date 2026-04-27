import { pgTable, serial, text, timestamp, numeric } from "drizzle-orm/pg-core";

export const calendarEventsTable = pgTable("calendar_events", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull(),
  title: text("title").notNull(),
  amount: numeric("amount", { precision: 10, scale: 2 }),
  type: text("type").notNull().default("reminder"), // 'payment' | 'reminder'
  notes: text("notes"),
  date: timestamp("date").notNull(),
});

export type CalendarEvent = typeof calendarEventsTable.$inferSelect;
