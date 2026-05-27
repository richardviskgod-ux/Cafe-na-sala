import { pgTable, serial, varchar, timestamp, integer, boolean, text } from "drizzle-orm/pg-core";

export const reviewsTable = pgTable("reviews", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 255 }).notNull(),
  clientId: integer("client_id"),
  clientName: varchar("client_name", { length: 255 }).notNull(),
  rating: integer("rating").notNull().default(5),
  comment: text("comment"),
  category: varchar("category", { length: 100 }).default("Geral"),
  source: varchar("source", { length: 100 }).default("Presencial"),
  responded: boolean("responded").default(false),
  responseText: text("response_text"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type Review = typeof reviewsTable.$inferSelect;
