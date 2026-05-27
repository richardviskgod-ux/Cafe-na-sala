import { pgTable, serial, varchar, timestamp, boolean, jsonb, text } from "drizzle-orm/pg-core";

export const checklistsTable = pgTable("checklists", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 255 }).notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  description: text("description"),
  category: varchar("category", { length: 100 }).default("Outro"),
  items: jsonb("items").notNull().default([]),
  recurring: boolean("recurring").default(false),
  frequency: varchar("frequency", { length: 50 }).default("daily"),
  lastReset: varchar("last_reset", { length: 10 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type Checklist = typeof checklistsTable.$inferSelect;
