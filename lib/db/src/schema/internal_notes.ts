import { pgTable, serial, varchar, text, timestamp, boolean } from "drizzle-orm/pg-core";

export const internalNotesTable = pgTable("internal_notes", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 255 }).notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  content: text("content").notNull(),
  color: varchar("color", { length: 20 }).notNull().default("yellow"),
  pinned: boolean("pinned").notNull().default(false),
  tags: text("tags"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export type InternalNote = typeof internalNotesTable.$inferSelect;
