import { requireAuth } from "../middlewares/requireAuth";
import { Router, type IRouter } from "express";
import { db, promotionsTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";

const router: IRouter = Router();

function fmt(p: typeof promotionsTable.$inferSelect) {
  return {
    id: p.id, name: p.name, description: p.description,
    discountType: p.discountType, discountValue: parseFloat(p.discountValue),
    minPurchase: parseFloat(p.minPurchase || "0"),
    startDate: p.startDate, endDate: p.endDate, active: p.active,
    appliesTo: p.appliesTo, productIds: JSON.parse(p.productIds || "[]"),
    usageCount: parseInt(p.usageCount || "0"),
    createdAt: p.createdAt.toISOString(),
  };
}

router.get("/promotions", requireAuth, async (req, res) => {
  const rows = await db.select().from(promotionsTable)
    .where(eq(promotionsTable.userId, req.dbUser.id)).orderBy(desc(promotionsTable.createdAt));
  res.json(rows.map(fmt));
});

router.post("/promotions", requireAuth, async (req, res) => {
  const { name, description, discountType, discountValue, minPurchase, startDate, endDate, appliesTo } = req.body;
  if (!name || discountValue === undefined) { res.status(400).json({ error: "name e discountValue são obrigatórios" }); return; }
  const [row] = await db.insert(promotionsTable).values({
    userId: req.dbUser.id, name, description: description || null,
    discountType: discountType || "percent", discountValue: String(parseFloat(discountValue)),
    minPurchase: minPurchase ? String(parseFloat(minPurchase)) : "0",
    startDate: startDate || null, endDate: endDate || null,
    appliesTo: appliesTo || "all",
  }).returning();
  res.status(201).json(fmt(row));
});

router.patch("/promotions/:id", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const { active, name, description, discountValue, minPurchase, startDate, endDate } = req.body;
  const [row] = await db.update(promotionsTable).set({
    active, name, description,
    discountValue: discountValue !== undefined ? String(parseFloat(discountValue)) : undefined,
    minPurchase: minPurchase !== undefined ? String(parseFloat(minPurchase)) : undefined,
    startDate, endDate, updatedAt: new Date(),
  }).where(and(eq(promotionsTable.id, id), eq(promotionsTable.userId, req.dbUser.id))).returning();
  if (!row) { res.status(404).json({ error: "Promoção não encontrada" }); return; }
  res.json(fmt(row));
});

router.delete("/promotions/:id", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  await db.delete(promotionsTable).where(and(eq(promotionsTable.id, id), eq(promotionsTable.userId, req.dbUser.id)));
  res.json({ success: true });
});

export default router;
