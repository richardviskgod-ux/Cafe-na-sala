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

router.get("/financial-goals", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const rows = await db.select().from(financialGoalsTable).where(eq(financialGoalsTable.userId, req.user.id));
  res.json(rows.map(fmt));
});

router.post("/financial-goals", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { category, periodKey, targetAmount, label } = req.body;
  if (!category || !periodKey || !targetAmount) { res.status(400).json({ error: "category, periodKey, targetAmount são obrigatórios" }); return; }
  const [row] = await db.insert(financialGoalsTable).values({
    userId: req.user.id, category, periodKey, targetAmount: String(targetAmount), label: label || null,
  }).returning();
  res.status(201).json(fmt(row));
});

router.patch("/financial-goals/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  const { category, periodKey, targetAmount, label } = req.body;
  const [row] = await db.update(financialGoalsTable).set({
    category, periodKey, targetAmount: targetAmount ? String(targetAmount) : undefined, label,
  }).where(and(eq(financialGoalsTable.id, id), eq(financialGoalsTable.userId, req.user.id))).returning();
  if (!row) { res.status(404).json({ error: "Meta não encontrada" }); return; }
  res.json(fmt(row));
});

router.delete("/financial-goals/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  await db.delete(financialGoalsTable).where(and(eq(financialGoalsTable.id, id), eq(financialGoalsTable.userId, req.user.id)));
  res.json({ success: true });
});

export default router;
