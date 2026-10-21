import { pgTable, serial, text, integer, boolean, date, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { productsTable } from "./products";

export const tracePartsTable = pgTable("trace_parts", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull(),
  productId: integer("product_id").notNull().references(() => productsTable.id),
  internalCode: text("internal_code").notNull(),
  description: text("description").notNull().default(""),
  manufacturer: text("manufacturer").notNull().default(""),
  brand: text("brand").notNull().default(""),
  model: text("model").notNull().default(""),
  gtin: text("gtin"),
  trackingMode: text("tracking_mode").notNull().default("unit"),
  requiresInmetro: boolean("requires_inmetro").notNull().default(false),
  certificationNumber: text("certification_number"),
  certificationSeal: text("certification_seal"),
  certificationExpiresAt: date("certification_expires_at", { mode: "string" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [uniqueIndex("trace_part_code_unique").on(t.userId, t.internalCode), uniqueIndex("trace_part_product_unique").on(t.productId)]);
export const insertTracePartSchema = createInsertSchema(tracePartsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type TracePart = typeof tracePartsTable.$inferSelect;
