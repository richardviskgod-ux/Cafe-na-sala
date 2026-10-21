import { pgTable, serial, text, integer, date, numeric, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { suppliersTable } from "./suppliers";
import { documentsTable } from "./documents";
export const traceInvoicesTable = pgTable("trace_invoices", {
  id: serial("id").primaryKey(), userId: text("user_id").notNull(),
  supplierId: integer("supplier_id").notNull().references(() => suppliersTable.id),
  documentId: integer("document_id").notNull().references(() => documentsTable.id),
  number: text("number").notNull(), series: text("series").notNull().default("1"),
  accessKey: text("access_key"),
  issuedAt: date("issued_at", { mode: "string" }).notNull(),
  total: numeric("total", { precision: 12, scale: 2 }).notNull(),
  notes: text("notes").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [uniqueIndex("trace_invoice_key_unique").on(t.userId, t.accessKey), uniqueIndex("trace_invoice_number_unique").on(t.userId, t.supplierId, t.series, t.number)]);
export const insertTraceInvoiceSchema = createInsertSchema(traceInvoicesTable).omit({ id: true, createdAt: true });
export type TraceInvoice = typeof traceInvoicesTable.$inferSelect;
