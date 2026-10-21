import { requireAuth } from "../middlewares/requireAuth";
import { Router, type IRouter } from "express";
import { db, stockMovementsTable, productsTable, tracePartsTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";
import { logAudit } from "../lib/audit";

const router: IRouter = Router();

router.get("/stock-movements", requireAuth, async (req, res) => {
  const limit = parseInt(req.query.limit as string) || 50;
  const productId = req.query.productId ? parseInt(req.query.productId as string) : undefined;

  let query = db.select().from(stockMovementsTable)
    .where(productId
      ? and(eq(stockMovementsTable.userId, req.dbUser.id), eq(stockMovementsTable.productId, productId))
      : eq(stockMovementsTable.userId, req.dbUser.id))
    .orderBy(desc(stockMovementsTable.createdAt))
    .limit(limit);

  const rows = await query;
  res.json(rows.map(r => ({
    id: r.id,
    productId: r.productId,
    productName: r.productName,
    type: r.type,
    quantity: r.quantity,
    previousStock: r.previousStock,
    newStock: r.newStock,
    costPrice: r.costPrice ? parseFloat(r.costPrice) : null,
    note: r.note,
    createdAt: r.createdAt.toISOString(),
  })));
});

router.post("/stock-movements", requireAuth, async (req, res) => {
  const { productId, type, quantity, costPrice, note } = req.body;
  if (!productId || !type || !quantity) {
    res.status(400).json({ error: "productId, type, quantity são obrigatórios" });
    return;
  }

  const [product] = await db.select().from(productsTable)
    .where(and(eq(productsTable.id, productId), eq(productsTable.userId, req.dbUser.id)));
  if (!product) { res.status(404).json({ error: "Produto não encontrado" }); return; }
  const [traced] = await db.select({ id: tracePartsTable.id }).from(tracePartsTable).where(and(eq(tracePartsTable.productId, product.id), eq(tracePartsTable.userId, req.dbUser.id)));
  if (traced) { res.status(409).json({ error: "Peça rastreável: registre entrada, retirada ou devolução no módulo Rastreabilidade." }); return; }

  const prevStock = product.stock;
  const delta = type === "in" ? parseInt(quantity) : -parseInt(quantity);
  const newStock = Math.max(0, prevStock + delta);

  // Update product stock
  await db.update(productsTable)
    .set({ stock: newStock })
    .where(eq(productsTable.id, productId));

  // Record movement
  const [movement] = await db.insert(stockMovementsTable).values({
    userId: req.dbUser.id,
    productId: product.id,
    productName: product.name,
    type,
    quantity: Math.abs(parseInt(quantity)),
    previousStock: prevStock,
    newStock,
    costPrice: costPrice ? String(parseFloat(costPrice)) : null,
    note: note || null,
  }).returning();

  await logAudit({
    userId: req.dbUser.id, action: "STOCK_MOVEMENT", entity: "products", entityId: productId,
    description: `Movimentação de estoque: ${product.name}`,
    details: { type, quantity, prevStock, newStock, product: product.name },
  });

  res.status(201).json({
    id: movement.id,
    productId: movement.productId,
    productName: movement.productName,
    type: movement.type,
    quantity: movement.quantity,
    previousStock: movement.previousStock,
    newStock: movement.newStock,
    note: movement.note,
    createdAt: movement.createdAt.toISOString(),
  });
});

export default router;
