import { pgTable, serial, varchar, text, numeric, integer, timestamp } from "drizzle-orm/pg-core";

export const clientSegmentsTable = pgTable("client_segments", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 255 }).notNull(),
  name: varchar("name", { length: 100 }).notNull(),
  description: text("description"),
  minPurchases: integer("min_purchases").default(0),
  maxPurchases: integer("max_purchases"),
  minLifetimeValue: numeric("min_lifetime_value", { precision: 12, scale: 2 }).default("0"),
  maxLifetimeValue: numeric("max_lifetime_value", { precision: 12, scale: 2 }),
  color: varchar("color", { length: 30 }).default("violet"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type ClientSegment = typeof clientSegmentsTable.$inferSelect;
