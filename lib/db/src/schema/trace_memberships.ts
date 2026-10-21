import { pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
export const traceMembershipsTable = pgTable("trace_memberships", {
  id: serial("id").primaryKey(), userId: text("user_id").notNull(),
  memberId: text("member_id").notNull(), role: text("role").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [uniqueIndex("trace_membership_unique").on(t.userId, t.memberId)]);
export const insertTraceMembershipSchema = createInsertSchema(traceMembershipsTable).omit({ id: true, createdAt: true });
export type TraceMembership = typeof traceMembershipsTable.$inferSelect;
