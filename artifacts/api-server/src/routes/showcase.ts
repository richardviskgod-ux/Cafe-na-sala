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

router.get("/showcase", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const rows = await db.select().from(showcaseItemsTable)
    .where(eq(showcaseItemsTable.userId, req.user.id))
    .orderBy(asc(showcaseItemsTable.sortOrder), desc(showcaseItemsTable.featured));
  res.json(rows.map(fmt));
});

router.post("/showcase", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { name, description, price, imageUrl, available, featured, category, productId, sortOrder } = req.body;
  if (!name || price === undefined) { res.status(400).json({ error: "name e price são obrigatórios" }); return; }
  const [row] = await db.insert(showcaseItemsTable).values({
    userId: req.user.id, name, description: description || null,
    price: String(parseFloat(price)), imageUrl: imageUrl || null,
    available: available !== false, featured: featured === true,
    category: category || null, productId: productId || null,
    sortOrder: sortOrder || 0,
  }).returning();
  res.status(201).json(fmt(row));
});

router.patch("/showcase/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  const { name, description, price, imageUrl, available, featured, category, sortOrder } = req.body;
  const [row] = await db.update(showcaseItemsTable).set({
    name, description, price: price !== undefined ? String(parseFloat(price)) : undefined,
    imageUrl, available, featured, category, sortOrder, updatedAt: new Date(),
  }).where(and(eq(showcaseItemsTable.id, id), eq(showcaseItemsTable.userId, req.user.id))).returning();
  if (!row) { res.status(404).json({ error: "Item não encontrado" }); return; }
  res.json(fmt(row));
});

router.delete("/showcase/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  await db.delete(showcaseItemsTable).where(and(eq(showcaseItemsTable.id, id), eq(showcaseItemsTable.userId, req.user.id)));
  res.json({ success: true });
});

export default router;
