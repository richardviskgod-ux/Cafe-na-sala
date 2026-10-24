import { requireAuth } from "../middlewares/requireAuth";
import { Router, type IRouter } from "express";
import { db, stockMovementsTable, productsTable, tracePartsTable, auditLogsTable } from "@workspace/db";
import { eq, and, desc, sql } from "drizzle-orm";
import { z } from "zod/v4";
import { FinancialError, lockOwner } from "../lib/financial-operations";
import { financialHandler } from "../lib/financial-http";

const router: IRouter = Router();
router.get("/stock-report", requireAuth, async (req, res) => {
  const rows = await db.transaction(async tx => {
    const products = await tx.select().from(productsTable).where(eq(productsTable.userId, req.dbUser.id));
    const totals = await tx.select({
      productId: stockMovementsTable.productId, count: sql<number>`count(*)::int`,
      entries: sql<number>`coalesce(sum(greatest(new_stock - previous_stock, 0)), 0)::int`,
      exits: sql<number>`coalesce(sum(greatest(previous_stock - new_stock, 0)), 0)::int`,
    }).from(stockMovementsTable).where(eq(stockMovementsTable.userId, req.dbUser.id)).groupBy(stockMovementsTable.productId);
    const byId = new Map(totals.map(t => [t.productId, t]));
    return products.map(p => {
      const stats = byId.get(p.id);
      const stock = p.stock, minStock = p.minStock ?? 0;
      return { id: p.id, name: p.name, code: p.sku, stock, minStock,
        price: Number(p.price), cost: Number(p.costPrice), stockValue: Math.round(Number(p.costPrice) * 100) * stock / 100,
        inMoves: stats?.entries ?? 0, outMoves: stats?.exits ?? 0, totalMoves: stats?.count ?? 0,
        status: stock <= 0 ? "out" : stock <= minStock * .5 ? "critical" : stock <= minStock ? "low" : "ok" };
    });
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
  res.json(rows);
});

router.get("/stock-movements", requireAuth, async (req, res) => {
  const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 50));
  const productId = req.query.productId ? Number(req.query.productId) : undefined;
  if (productId !== undefined && !Number.isSafeInteger(productId)) { res.status(400).json({ error: "Produto inválido" }); return; }
  const rows = await db.select().from(stockMovementsTable).where(and(
    eq(stockMovementsTable.userId, req.dbUser.id), productId ? eq(stockMovementsTable.productId, productId) : undefined,
  )).orderBy(desc(stockMovementsTable.createdAt)).limit(limit);
  res.json(rows.map(r => ({ ...r, userId: undefined, costPrice: r.costPrice === null ? null : Number(r.costPrice), createdAt: r.createdAt.toISOString() })));
});
const schema = z.object({
  productId: z.number().int().positive(), type: z.enum(["in", "out"]),
  quantity: z.coerce.number().int().positive(), costPrice: z.coerce.number().nonnegative().optional(),
  note: z.string().max(2000).optional(),
});
router.post("/stock-movements", requireAuth, financialHandler(async (req, res) => {
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Movimentação inválida" }); return; }
  const body = parsed.data, userId = req.dbUser.id;
  const movement = await db.transaction(async tx => {
    await lockOwner(tx, userId);
    const [product] = await tx.select().from(productsTable).where(and(eq(productsTable.id, body.productId), eq(productsTable.userId, userId))).for("update");
    if (!product) throw new FinancialError(404, "Produto não encontrado");
    const [traced] = await tx.select({ id: tracePartsTable.id }).from(tracePartsTable).where(and(eq(tracePartsTable.productId, product.id), eq(tracePartsTable.userId, userId)));
    if (traced) throw new FinancialError(409, "Movimente esta unidade pela Rastreabilidade.");
    const stock = product.stock + (body.type === "in" ? body.quantity : -body.quantity);
    if (stock < 0) throw new FinancialError(409, "Estoque insuficiente; nenhuma movimentação foi gravada");
    await tx.update(productsTable).set({ stock }).where(and(eq(productsTable.id, product.id), eq(productsTable.userId, userId)));
    const [row] = await tx.insert(stockMovementsTable).values({
      userId, productId: product.id, productName: product.name, type: body.type, quantity: body.quantity,
      previousStock: product.stock, newStock: stock, costPrice: body.costPrice?.toFixed(2), note: body.note || null,
    }).returning();
    await tx.insert(auditLogsTable).values({ userId, action: "STOCK_MOVEMENT", entity: "products", entityId: String(product.id),
      description: `Movimentação de ${product.name}`, details: { previousStock: product.stock, newStock: stock, movementId: row.id } });
    return row;
  });
  res.status(201).json({ ...movement, userId: undefined, createdAt: movement.createdAt.toISOString() });
}));
export default router;
