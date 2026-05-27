import { pgTable, serial, varchar, timestamp, numeric, integer, text } from "drizzle-orm/pg-core";

export const deliveriesTable = pgTable("deliveries", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 255 }).notNull(),
  clientId: integer("client_id"),
  clientName: varchar("client_name", { length: 255 }).notNull(),
  address: varchar("address", { length: 500 }).notNull(),
  phone: varchar("phone", { length: 50 }),
  products: varchar("products", { length: 500 }).notNull(),
  amount: numeric("amount", { precision: 12, scale: 2 }).notNull().default("0"),
  driver: varchar("driver", { length: 255 }),
  scheduledDate: varchar("scheduled_date", { length: 10 }).notNull(),
  scheduledTime: varchar("scheduled_time", { length: 5 }).notNull().default("08:00"),
  status: varchar("status", { length: 50 }).default("pending"),
  notes: text("notes"),
  saleId: integer("sale_id"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type Delivery = typeof deliveriesTable.$inferSelect;
