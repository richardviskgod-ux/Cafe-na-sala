import { pgTable, serial, varchar, numeric, timestamp, boolean, text, integer } from "drizzle-orm/pg-core";

export const subscriptionsTable = pgTable("subscriptions", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 255 }).notNull(),
  clientId: integer("client_id"),
  clientName: varchar("client_name", { length: 255 }),
  planName: varchar("plan_name", { length: 255 }).notNull(),
  description: text("description"),
  amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
  billingCycle: varchar("billing_cycle", { length: 20 }).notNull().default("monthly"),
  status: varchar("status", { length: 20 }).notNull().default("active"),
  startDate: varchar("start_date", { length: 10 }).notNull(),
  nextBillingDate: varchar("next_billing_date", { length: 10 }),
  paymentMethod: varchar("payment_method", { length: 50 }),
  autoRenew: boolean("auto_renew").notNull().default(true),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export type Subscription = typeof subscriptionsTable.$inferSelect;
