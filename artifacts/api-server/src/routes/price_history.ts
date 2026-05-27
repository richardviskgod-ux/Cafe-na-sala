import { Router, type IRouter } from "express";
import { db, priceHistoryTable, productsTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";

const router: IRouter = Router();

function fmt(r: typeof priceHistoryTable.$inferSelect) {
  return {
    id: r.id, productId: r.productId, productName: r.productName,
    oldPrice: parseFloat(r.oldPrice as string),
    newPrice: parseFloat(r.newPrice as string),
    reason: r.reason, createdAt: r.createdAt.toISOString(),
  };
}

router.get("/price-history", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const rows = await db.select().from(priceHistoryTable)
    .where(eq(priceHistoryTable.userId, req.user.id)).orderBy(desc(priceHistoryTable.createdAt)).limit(500);
  res.json(rows.map(fmt));
});

// Update product price and record history
router.patch("/products/:id/price", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  const { price, reason } = req.body;
  if (!price) { res.status(400).json({ error: "price é obrigatório" }); return; }

  // Get current product
  const [product] = await db.select().from(productsTable)
    .where(and(eq(productsTable.id, id), eq(productsTable.userId, req.user.id)));
  if (!product) { res.status(404).json({ error: "Produto não encontrado" }); return; }

  // Record history
  await db.insert(priceHistoryTable).values({
    userId: req.user.id, productId: id, productName: product.name,
    oldPrice: product.price as string,
    newPrice: price.toString(),
    reason: reason || null,
  });

  // Update product price
  const [updated] = await db.update(productsTable).set({ price: price.toString() })
    .where(and(eq(productsTable.id, id), eq(productsTable.userId, req.user.id))).returning();

  res.json({ success: true, product: updated });
});

export default router;
