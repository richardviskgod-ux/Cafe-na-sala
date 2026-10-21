import { requireAuth } from "../middlewares/requireAuth";
import { Router, type IRouter } from "express";
import { db, priceHistoryTable, productsTable, tracePartsTable } from "@workspace/db";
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

router.get("/price-history", requireAuth, async (req, res) => {
  const rows = await db.select().from(priceHistoryTable)
    .where(eq(priceHistoryTable.userId, req.dbUser.id)).orderBy(desc(priceHistoryTable.createdAt)).limit(500);
  res.json(rows.map(fmt));
});

// Update product price and record history
router.patch("/products/:id/price", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const { price, reason } = req.body;
  if (!price) { res.status(400).json({ error: "price é obrigatório" }); return; }

  // Get current product
  const [product] = await db.select().from(productsTable)
    .where(and(eq(productsTable.id, id), eq(productsTable.userId, req.dbUser.id)));
  if (!product) { res.status(404).json({ error: "Produto não encontrado" }); return; }
  const [traced] = await db.select({ id: tracePartsTable.id }).from(tracePartsTable).where(and(eq(tracePartsTable.productId, id), eq(tracePartsTable.userId, req.dbUser.id)));
  if (traced) { res.status(409).json({ error: "Edite o preço desta peça na Rastreabilidade para registrar a alteração com auditoria." }); return; }

  // Record history
  await db.insert(priceHistoryTable).values({
    userId: req.dbUser.id, productId: id, productName: product.name,
    oldPrice: product.price as string,
    newPrice: price.toString(),
    reason: reason || null,
  });

  // Update product price
  const [updated] = await db.update(productsTable).set({ price: price.toString() })
    .where(and(eq(productsTable.id, id), eq(productsTable.userId, req.dbUser.id))).returning();

  res.json({ success: true, product: updated });
});

export default router;
