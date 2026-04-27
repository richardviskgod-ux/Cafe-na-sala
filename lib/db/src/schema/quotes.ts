import { pgTable, serial, varchar, numeric, timestamp, text } from "drizzle-orm/pg-core";

export const quotesTable = pgTable("quotes", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 255 }).notNull(),
  clientName: varchar("client_name", { length: 255 }).notNull(),
  title: varchar("title", { length: 500 }).notNull(),
  items: text("items").notNull(), // JSON: [{description, quantity, unitPrice}]
  notes: text("notes"),
  validUntil: timestamp("valid_until"),
  status: varchar("status", { length: 20 }).default("pending").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
