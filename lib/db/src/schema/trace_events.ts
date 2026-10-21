import { pgTable, serial, text, integer, timestamp, jsonb, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { traceUnitsTable } from "./trace_units";
import { tracePartsTable } from "./trace_parts";
import { traceLotsTable } from "./trace_lots";
export const traceEventsTable = pgTable("trace_events", {
  id: serial("id").primaryKey(), userId: text("user_id").notNull(),
  unitId: integer("unit_id").references(() => traceUnitsTable.id),
  partId: integer("part_id").references(() => tracePartsTable.id),
  lotId: integer("lot_id").references(() => traceLotsTable.id),
  type: text("type").notNull(), reason: text("reason").notNull(),
  actorId: text("actor_id").notNull(), actorName: text("actor_name").notNull(),
  happenedAt: timestamp("happened_at", { withTimezone: true }).notNull().defaultNow(),
  recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
  details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
}, t => [index("trace_event_unit_idx").on(t.userId, t.unitId, t.happenedAt)]);
export const insertTraceEventSchema = createInsertSchema(traceEventsTable).omit({ id: true, recordedAt: true });
export type TraceEvent = typeof traceEventsTable.$inferSelect;
