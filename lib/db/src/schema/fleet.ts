import { pgTable, serial, varchar, timestamp, numeric, integer, text } from "drizzle-orm/pg-core";

export const fleetTable = pgTable("fleet", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 255 }).notNull(),
  plate: varchar("plate", { length: 20 }).notNull(),
  model: varchar("model", { length: 255 }).notNull(),
  year: integer("year").notNull(),
  driver: varchar("driver", { length: 255 }),
  fuel: varchar("fuel", { length: 50 }).default("Gasolina"),
  status: varchar("status", { length: 50 }).default("active"),
  lastMaintenance: varchar("last_maintenance", { length: 10 }),
  nextMaintenance: varchar("next_maintenance", { length: 10 }),
  odometer: numeric("odometer", { precision: 12, scale: 1 }).default("0"),
  fuelCost: numeric("fuel_cost", { precision: 12, scale: 2 }).default("0"),
  maintenanceCost: numeric("maintenance_cost", { precision: 12, scale: 2 }).default("0"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type Fleet = typeof fleetTable.$inferSelect;
