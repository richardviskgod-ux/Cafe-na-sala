import { pgTable, serial, text, jsonb, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
export const traceRequestsTable = pgTable("trace_requests", {
  id: serial("id").primaryKey(), userId: text("user_id").notNull(),
  requestId: text("request_id").notNull(), fingerprint: text("fingerprint").notNull(),
  response: jsonb("response").$type<{ success: boolean; message: string; id?: number }>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [uniqueIndex("trace_request_unique").on(t.userId, t.requestId)]);
export const insertTraceRequestSchema = createInsertSchema(traceRequestsTable).omit({ id: true, createdAt: true });
