import { pgTable, serial, varchar, numeric, integer, timestamp, text } from "drizzle-orm/pg-core";

export const purchaseOrdersTable = pgTable("purchase_orders", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 255 }).notNull(),
  orderNumber: varchar("order_number", { length: 50 }).notNull(),
  supplierId: integer("supplier_id"),
  supplierName: varchar("supplier_name", { length: 255 }),
  status: varchar("status", { length: 30 }).notNull().default("pending"),
  totalAmount: numeric("total_amount", { precision: 12, scale: 2 }).notNull().default("0"),
  items: text("items").notNull().default("[]"),
  notes: text("notes"),
  expectedDate: varchar("expected_date", { length: 10 }),
  receivedDate: varchar("received_date", { length: 10 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export type PurchaseOrder = typeof purchaseOrdersTable.$inferSelect;
