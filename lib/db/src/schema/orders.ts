import { pgTable, serial, text, numeric, integer, timestamp } from "drizzle-orm/pg-core";

export const ordersTable = pgTable("orders", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull(),
  clientId: integer("client_id"),
  clientName: text("client_name").notNull().default(""),
  vehicleId: integer("vehicle_id"),
  vehicleLabel: text("vehicle_label"),
  device: text("device").notNull(),
  problem: text("problem").notNull(),
  service: text("service").notNull().default(""),
  price: numeric("price", { precision: 10, scale: 2 }).notNull(),
  status: text("status").notNull().default("pendente"),
  notes: text("notes"),
  pdvPaidAt: timestamp("pdv_paid_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const orderPartsTable = pgTable("order_parts", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull(),
  orderId: integer("order_id").notNull(),
  productId: integer("product_id").notNull(),
  productName: text("product_name").notNull(),
  quantity: integer("quantity").notNull(),
  unitPrice: numeric("unit_price", { precision: 10, scale: 2 }).notNull(),
  status: text("status").notNull().default("reserved"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type Order = typeof ordersTable.$inferSelect;
export type InsertOrder = typeof ordersTable.$inferInsert;
export type OrderPart = typeof orderPartsTable.$inferSelect;
