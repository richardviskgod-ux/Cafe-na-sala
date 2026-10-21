import { pgTable, serial, text, integer, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { clientsTable } from "./clients";
export const traceVehiclesTable = pgTable("trace_vehicles", {
  id: serial("id").primaryKey(), userId: text("user_id").notNull(),
  clientId: integer("client_id").notNull().references(() => clientsTable.id),
  plate: text("plate").notNull(), vin: text("vin").notNull(), model: text("model").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [uniqueIndex("trace_vehicle_plate_unique").on(t.userId, t.plate), uniqueIndex("trace_vehicle_vin_unique").on(t.userId, t.vin)]);
export const insertTraceVehicleSchema = createInsertSchema(traceVehiclesTable).omit({ id: true, createdAt: true });
export type TraceVehicle = typeof traceVehiclesTable.$inferSelect;
