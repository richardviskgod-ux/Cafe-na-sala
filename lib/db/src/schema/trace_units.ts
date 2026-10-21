import { pgTable, serial, text, integer, boolean, timestamp, uniqueIndex, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { tracePartsTable } from "./trace_parts";
import { traceLotsTable } from "./trace_lots";
import { traceInvoicesTable } from "./trace_invoices";
import { traceVehiclesTable } from "./trace_vehicles";
import { suppliersTable } from "./suppliers";
import { serviceOrdersTable } from "./service_orders";
export const traceUnitsTable = pgTable("trace_units", {
  id: serial("id").primaryKey(), userId: text("user_id").notNull(),
  partId: integer("part_id").notNull().references(() => tracePartsTable.id),
  lotId: integer("lot_id").notNull().references(() => traceLotsTable.id),
  internalSerial: text("internal_serial").notNull(),
  manufacturerSerial: text("manufacturer_serial"),
  invoiceId: integer("invoice_id").references(() => traceInvoicesTable.id),
  supplierId: integer("supplier_id").references(() => suppliersTable.id),
  status: text("status").notNull().default("in_stock"),
  location: text("location").notNull().default(""),
  blocked: boolean("blocked").notNull().default(false),
  blockReason: text("block_reason"), blockedBy: text("blocked_by"),
  blockedAt: timestamp("blocked_at", { withTimezone: true }),
  serviceOrderId: integer("service_order_id").references(() => serviceOrdersTable.id),
  vehicleId: integer("vehicle_id").references(() => traceVehiclesTable.id),
  technicianName: text("technician_name"),
  receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [
  uniqueIndex("trace_unit_internal_unique").on(t.internalSerial),
  uniqueIndex("trace_unit_serial_unique").on(t.userId, t.manufacturerSerial),
  index("trace_unit_owner_part_idx").on(t.userId, t.partId),
]);
export const insertTraceUnitSchema = createInsertSchema(traceUnitsTable).omit({ id: true, updatedAt: true });
export type TraceUnit = typeof traceUnitsTable.$inferSelect;
