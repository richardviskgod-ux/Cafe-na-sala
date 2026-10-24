import { requireAuth } from "../middlewares/requireAuth";
import { Router, type IRouter } from "express";
import { db, priceHistoryTable, productsTable, tracePartsTable, auditLogsTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";
import { z } from "zod/v4";
import { FinancialError, lockOwner } from "../lib/financial-operations";
import { financialHandler, financialId } from "../lib/financial-http";

const router: IRouter = Router();
router.get("/price-history", requireAuth, async (req, res) => {
  const rows = await db.select().from(priceHistoryTable).where(eq(priceHistoryTable.userId, req.dbUser.id)).orderBy(desc(priceHistoryTable.createdAt));
  res.json(rows.map(r => ({ ...r, userId: undefined, oldPrice: Number(r.oldPrice), newPrice: Number(r.newPrice),
    oldCost: r.oldCost === null ? null : Number(r.oldCost), newCost: r.newCost === null ? null : Number(r.newCost),
    createdAt: r.createdAt.toISOString() })));
});
const amount = z.number().min(0).max(99999999.99).refine(n => Math.abs(n * 100 - Math.round(n * 100)) < 0.00001, "Use até duas casas decimais");
const priceSchema = z.object({
  price: amount.optional(), cost: amount.optional(), reason: z.string().max(500).optional(),
  expectedPrice: amount.optional(), expectedCost: amount.optional(),
}).refine(v => v.price !== undefined || v.cost !== undefined, "Informe compra ou venda");

router.patch("/products/:id/price", requireAuth, financialHandler(async (req, res) => {
  const id = financialId(req.params.id);
  const parsed = priceSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const body = parsed.data;
  const product = await db.transaction(async tx => {
    await lockOwner(tx, req.dbUser.id);
    const [product] = await tx.select().from(productsTable).where(and(eq(productsTable.id, id), eq(productsTable.userId, req.dbUser.id))).for("update");
    if (!product) throw new FinancialError(404, "Produto não encontrado");
    const [traced] = await tx.select({ id: tracePartsTable.id }).from(tracePartsTable).where(and(eq(tracePartsTable.productId, id), eq(tracePartsTable.userId, req.dbUser.id)));
    if (traced) throw new FinancialError(409, "Atualize a peça na Rastreabilidade para preservar sua auditoria.");
    if ((body.expectedPrice !== undefined && body.expectedPrice !== Number(product.price)) ||
        (body.expectedCost !== undefined && body.expectedCost !== Number(product.costPrice))) {
      throw new FinancialError(409, "Preço alterado por outra sessão. Atualize os dados antes de salvar.");
    }
    const price = (body.price ?? Number(product.price)).toFixed(2);
    const cost = (body.cost ?? Number(product.costPrice)).toFixed(2);
    if (Number(price) === Number(product.price) && Number(cost) === Number(product.costPrice)) return product;
    await tx.insert(priceHistoryTable).values({
      userId: req.dbUser.id, productId: id, productName: product.name,
      oldPrice: product.price, newPrice: price, oldCost: product.costPrice, newCost: cost, reason: body.reason || null,
    });
    const [updated] = await tx.update(productsTable).set({ price, costPrice: cost }).where(and(eq(productsTable.id, id), eq(productsTable.userId, req.dbUser.id))).returning();
    await tx.insert(auditLogsTable).values({
      userId: req.dbUser.id, action: "PRICE_UPDATE", entity: "products", entityId: String(id),
      description: `Atualização de preço de ${product.name}`,
      details: { oldPrice: product.price, newPrice: price, oldCost: product.costPrice, newCost: cost },
    });
    return updated;
  });
  res.json({ success: true, product });
}));
export default router;
