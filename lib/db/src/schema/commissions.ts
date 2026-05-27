import { pgTable, serial, integer, varchar, numeric, timestamp, boolean } from "drizzle-orm/pg-core";

export const commissionsTable = pgTable("commissions", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 255 }).notNull(),
  sellerId: integer("seller_id").notNull(),
  sellerName: varchar("seller_name", { length: 255 }).notNull(),
  saleId: integer("sale_id"),
  periodKey: varchar("period_key", { length: 10 }).notNull(),
  baseAmount: numeric("base_amount", { precision: 12, scale: 2 }).notNull(),
  rate: numeric("rate", { precision: 5, scale: 2 }).notNull(),
  commissionAmount: numeric("commission_amount", { precision: 12, scale: 2 }).notNull(),
  paid: boolean("paid").notNull().default(false),
  paidAt: timestamp("paid_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type Commission = typeof commissionsTable.$inferSelect;
