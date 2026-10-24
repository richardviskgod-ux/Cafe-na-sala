import { pgTable, serial, varchar, text, numeric, timestamp, boolean } from "drizzle-orm/pg-core";

export const suppliersTable = pgTable("suppliers", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 255 }).notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  tradeName: varchar("trade_name", { length: 255 }),
  registrationStatus: varchar("registration_status", { length: 100 }),
  cnpj: varchar("cnpj", { length: 20 }),
  email: varchar("email", { length: 255 }),
  phone: varchar("phone", { length: 30 }),
  contact: varchar("contact", { length: 255 }),
  address: text("address"),
  city: varchar("city", { length: 100 }),
  state: varchar("state", { length: 2 }),
  category: varchar("category", { length: 100 }),
  paymentTerms: varchar("payment_terms", { length: 100 }),
  website: varchar("website", { length: 255 }),
  notes: text("notes"),
  active: boolean("active").notNull().default(true),
  totalOrders: numeric("total_orders", { precision: 12, scale: 2 }).notNull().default("0"),
  lastOrderDate: varchar("last_order_date", { length: 10 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export type Supplier = typeof suppliersTable.$inferSelect;
