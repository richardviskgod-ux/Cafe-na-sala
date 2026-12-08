import { pgTable, serial, text, numeric, integer, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

export const nfeImportsTable = pgTable("nfe_imports", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull(),
  accessKey: text("access_key").notNull(),
  invoiceNumber: text("invoice_number").notNull(),
  series: text("series").notNull().default("1"),
  supplierName: text("supplier_name").notNull(),
  supplierCnpj: text("supplier_cnpj").notNull(),
  totalValue: numeric("total_value", { precision: 12, scale: 2 }).notNull().default("0"),
  itemsCount: integer("items_count").notNull().default(0),
  billsCreated: integer("bills_created").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  uniqueIndex("nfe_imports_user_key_unique").on(t.userId, t.accessKey),
]);

export type NfeImport = typeof nfeImportsTable.$inferSelect;
