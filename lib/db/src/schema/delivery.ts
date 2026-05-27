import { pgTable, serial, varchar, text, numeric, timestamp, integer } from "drizzle-orm/pg-core";

export const DELIVERY_STATUSES = ["recebido", "preparando", "saiu", "entregue", "cancelado"] as const;
export type DeliveryStatus = typeof DELIVERY_STATUSES[number];

export const deliveryOrdersTable = pgTable("delivery_orders", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 255 }).notNull(),
  clientName: varchar("client_name", { length: 255 }).notNull(),
  clientPhone: varchar("client_phone", { length: 30 }),
  address: text("address").notNull(),
  items: text("items").notNull(),
  totalValue: numeric("total_value", { precision: 10, scale: 2 }).notNull().default("0"),
  deliveryFee: numeric("delivery_fee", { precision: 10, scale: 2 }).notNull().default("0"),
  paymentMethod: varchar("payment_method", { length: 50 }).notNull().default("Dinheiro"),
  status: varchar("status", { length: 30 }).notNull().default("recebido"),
  delivererId: integer("deliverer_id"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export type DeliveryOrder = typeof deliveryOrdersTable.$inferSelect;
