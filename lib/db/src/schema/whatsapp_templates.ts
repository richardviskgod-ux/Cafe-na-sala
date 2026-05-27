import { pgTable, serial, varchar, text, timestamp, integer } from "drizzle-orm/pg-core";

export const whatsappTemplatesTable = pgTable("whatsapp_templates", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 255 }).notNull(),
  name: varchar("name", { length: 100 }).notNull(),
  category: varchar("category", { length: 50 }).notNull().default("general"),
  message: text("message").notNull(),
  variables: text("variables").default("[]"),
  usageCount: integer("usage_count").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export type WhatsappTemplate = typeof whatsappTemplatesTable.$inferSelect;
