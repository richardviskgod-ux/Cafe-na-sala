import { requireAuth } from "../middlewares/requireAuth";
import { Router, type IRouter } from "express";
import { db, financialGoalsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

const router: IRouter = Router();

function fmt(g: typeof financialGoalsTable.$inferSelect) {
  return {
    id: g.id, category: g.category, periodKey: g.periodKey,
    targetAmount: parseFloat(g.targetAmount as any), label: g.label,
    createdAt: g.createdAt.toISOString(),
  };
}

router.get("/financial-goals", requireAuth, async (req, res) => {
  const rows = await db.select().from(financialGoalsTable).where(eq(financialGoalsTable.userId, req.dbUser.id));
  res.json(rows.map(fmt));
});

router.post("/financial-goals", requireAuth, async (req, res) => {
  const { category, periodKey, targetAmount, label } = req.body;
  if (!category || !periodKey || !targetAmount) { res.status(400).json({ error: "category, periodKey, targetAmount são obrigatórios" }); return; }
  const [row] = await db.insert(financialGoalsTable).values({
    userId: req.dbUser.id, category, periodKey, targetAmount: String(targetAmount), label: label || null,
  }).returning();
  res.status(201).json(fmt(row));
});

router.patch("/financial-goals/:id", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const { category, periodKey, targetAmount, label } = req.body;
  const [row] = await db.update(financialGoalsTable).set({
    category, periodKey, targetAmount: targetAmount ? String(targetAmount) : undefined, label,
  }).where(and(eq(financialGoalsTable.id, id), eq(financialGoalsTable.userId, req.dbUser.id))).returning();
  if (!row) { res.status(404).json({ error: "Meta não encontrada" }); return; }
  res.json(fmt(row));
});

router.delete("/financial-goals/:id", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  await db.delete(financialGoalsTable).where(and(eq(financialGoalsTable.id, id), eq(financialGoalsTable.userId, req.dbUser.id)));
  res.json({ success: true });
});

export default router;
