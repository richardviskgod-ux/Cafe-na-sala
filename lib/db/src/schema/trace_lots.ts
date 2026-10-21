import { pgTable, serial, text, integer, boolean, date, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { tracePartsTable } from "./trace_parts";
export const traceLotsTable = pgTable("trace_lots", {
  id: serial("id").primaryKey(), userId: text("user_id").notNull(),
  partId: integer("part_id").notNull().references(() => tracePartsTable.id),
  code: text("code").notNull(),
  expiresAt: date("expires_at", { mode: "string" }),
  blocked: boolean("blocked").notNull().default(false),
  blockReason: text("block_reason"),
  blockedBy: text("blocked_by"),
  blockedAt: timestamp("blocked_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [uniqueIndex("trace_lot_code_unique").on(t.userId, t.partId, t.code)]);
export const insertTraceLotSchema = createInsertSchema(traceLotsTable).omit({ id: true, createdAt: true });
export type TraceLot = typeof traceLotsTable.$inferSelect;
