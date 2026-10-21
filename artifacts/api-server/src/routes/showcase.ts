import { requireAuth } from "../middlewares/requireAuth";
import { Router, type IRouter } from "express";
import { db, showcaseItemsTable } from "@workspace/db";
import { eq, and, asc, desc } from "drizzle-orm";

const router: IRouter = Router();

function fmt(s: typeof showcaseItemsTable.$inferSelect) {
  return {
    id: s.id, productId: s.productId, name: s.name,
    description: s.description, price: parseFloat(s.price),
    imageUrl: s.imageUrl, available: s.available, featured: s.featured,
    category: s.category, sortOrder: s.sortOrder, createdAt: s.createdAt.toISOString(),
  };
}

router.get("/showcase", requireAuth, async (req, res) => {
  const rows = await db.select().from(showcaseItemsTable)
    .where(eq(showcaseItemsTable.userId, req.dbUser.id))
    .orderBy(asc(showcaseItemsTable.sortOrder), desc(showcaseItemsTable.featured));
  res.json(rows.map(fmt));
});

router.post("/showcase", requireAuth, async (req, res) => {
  const { name, description, price, imageUrl, available, featured, category, productId, sortOrder } = req.body;
  if (!name || price === undefined) { res.status(400).json({ error: "name e price são obrigatórios" }); return; }
  const [row] = await db.insert(showcaseItemsTable).values({
    userId: req.dbUser.id, name, description: description || null,
    price: String(parseFloat(price)), imageUrl: imageUrl || null,
    available: available !== false, featured: featured === true,
    category: category || null, productId: productId || null,
    sortOrder: sortOrder || 0,
  }).returning();
  res.status(201).json(fmt(row));
});

router.patch("/showcase/:id", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const { name, description, price, imageUrl, available, featured, category, sortOrder } = req.body;
  const [row] = await db.update(showcaseItemsTable).set({
    name, description, price: price !== undefined ? String(parseFloat(price)) : undefined,
    imageUrl, available, featured, category, sortOrder, updatedAt: new Date(),
  }).where(and(eq(showcaseItemsTable.id, id), eq(showcaseItemsTable.userId, req.dbUser.id))).returning();
  if (!row) { res.status(404).json({ error: "Item não encontrado" }); return; }
  res.json(fmt(row));
});

router.delete("/showcase/:id", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  await db.delete(showcaseItemsTable).where(and(eq(showcaseItemsTable.id, id), eq(showcaseItemsTable.userId, req.dbUser.id)));
  res.json({ success: true });
});

export default router;
