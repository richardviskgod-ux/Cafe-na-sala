import { pgTable, serial, varchar, text, integer, timestamp } from "drizzle-orm/pg-core";

export const campaignsTable = pgTable("campaigns", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 255 }).notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  type: varchar("type", { length: 50 }).notNull().default("promo"),
  message: text("message").notNull(),
  targetSegment: varchar("target_segment", { length: 50 }).notNull().default("all"),
  status: varchar("status", { length: 20 }).notNull().default("draft"),
  sentCount: integer("sent_count").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export type Campaign = typeof campaignsTable.$inferSelect;
