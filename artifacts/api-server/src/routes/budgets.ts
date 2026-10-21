import { requireAuth } from "../middlewares/requireAuth";
import { Router, type IRouter } from "express";
import { db, budgetsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

const router: IRouter = Router();

function fmt(b: typeof budgetsTable.$inferSelect) {
  return {
    id: b.id,
    category: b.category,
    periodKey: b.periodKey,
    budgetAmount: parseFloat(b.budgetAmount),
    createdAt: b.createdAt.toISOString(),
  };
}

router.get("/budgets", requireAuth, async (req, res) => {
  const rows = await db.select().from(budgetsTable).where(eq(budgetsTable.userId, req.dbUser.id));
  res.json(rows.map(fmt));
});

router.post("/budgets", requireAuth, async (req, res) => {
  const { category, periodKey, budgetAmount } = req.body;
  if (!category || !periodKey || !budgetAmount) {
    res.status(400).json({ error: "category, periodKey e budgetAmount são obrigatórios" }); return;
  }
  // Upsert: delete existing for same category+period, then insert
  await db.delete(budgetsTable).where(
    and(eq(budgetsTable.userId, req.dbUser.id), eq(budgetsTable.category, category), eq(budgetsTable.periodKey, periodKey))
  );
  const [row] = await db.insert(budgetsTable).values({
    userId: req.dbUser.id, category, periodKey, budgetAmount: String(parseFloat(budgetAmount)),
  }).returning();
  res.status(201).json(fmt(row));
});

router.delete("/budgets/:id", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  await db.delete(budgetsTable).where(and(eq(budgetsTable.id, id), eq(budgetsTable.userId, req.dbUser.id)));
  res.json({ success: true });
});

export default router;
