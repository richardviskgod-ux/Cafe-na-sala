import { pgTable, serial, varchar, timestamp, text } from "drizzle-orm/pg-core";

export const documentsTable = pgTable("documents", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 255 }).notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  category: varchar("category", { length: 100 }).default("Outro"),
  description: text("description"),
  url: varchar("url", { length: 1000 }),
  expiresAt: varchar("expires_at", { length: 10 }),
  status: varchar("status", { length: 50 }).default("active"),
  tags: varchar("tags", { length: 500 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type Document = typeof documentsTable.$inferSelect;
