import { pgTable, serial, integer, text, doublePrecision, index, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { productsTable } from "./products";

export const productImagesTable = pgTable("product_images", {
  id: serial("id").primaryKey(),
  productId: integer("product_id").notNull().references(() => productsTable.id, { onDelete: "cascade" }),
  objectPath: text("object_path").notNull(),
  zoom: doublePrecision("zoom").notNull().default(1),
  position: integer("position").notNull(),
}, table => [
  index("product_images_product_idx").on(table.productId),
  uniqueIndex("product_images_position_unique").on(table.productId, table.position),
]);

export const insertProductImageSchema = createInsertSchema(productImagesTable).omit({ id: true });
export type InsertProductImage = z.infer<typeof insertProductImageSchema>;
export type ProductImage = typeof productImagesTable.$inferSelect;
