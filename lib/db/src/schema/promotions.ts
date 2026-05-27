import { pgTable, serial, varchar, numeric, boolean, text, timestamp } from "drizzle-orm/pg-core";

export const promotionsTable = pgTable("promotions", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 255 }).notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  description: text("description"),
  discountType: varchar("discount_type", { length: 20 }).notNull().default("percent"),
  discountValue: numeric("discount_value", { precision: 12, scale: 2 }).notNull(),
  minPurchase: numeric("min_purchase", { precision: 12, scale: 2 }).default("0"),
  startDate: varchar("start_date", { length: 10 }),
  endDate: varchar("end_date", { length: 10 }),
  active: boolean("active").notNull().default(true),
  appliesTo: varchar("applies_to", { length: 50 }).default("all"),
  productIds: text("product_ids").default("[]"),
  usageCount: numeric("usage_count", { precision: 10, scale: 0 }).notNull().default("0"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export type Promotion = typeof promotionsTable.$inferSelect;
