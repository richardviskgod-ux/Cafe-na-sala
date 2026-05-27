import { pgTable, serial, varchar, numeric, text, timestamp, integer } from "drizzle-orm/pg-core";

export const serviceOrdersTable = pgTable("service_orders", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 255 }).notNull(),
  orderNumber: varchar("order_number", { length: 50 }).notNull(),
  clientId: integer("client_id"),
  clientName: varchar("client_name", { length: 255 }),
  clientPhone: varchar("client_phone", { length: 30 }),
  status: varchar("status", { length: 30 }).notNull().default("open"),
  serviceType: varchar("service_type", { length: 100 }),
  description: text("description"),
  diagnosis: text("diagnosis"),
  resolution: text("resolution"),
  price: numeric("price", { precision: 12, scale: 2 }).default("0"),
  estimatedDelivery: varchar("estimated_delivery", { length: 10 }),
  deliveredAt: varchar("delivered_at", { length: 10 }),
  technicianName: varchar("technician_name", { length: 255 }),
  priority: varchar("priority", { length: 20 }).default("medium"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export type ServiceOrder = typeof serviceOrdersTable.$inferSelect;
