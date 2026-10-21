import { requireAuth } from "../middlewares/requireAuth";
import { Router, type IRouter } from "express";
import { db, costCentersTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

const router: IRouter = Router();

function fmt(r: typeof costCentersTable.$inferSelect) {
  return {
    id: r.id, name: r.name, description: r.description,
    budget: r.budget ? parseFloat(r.budget as string) : null,
    color: r.color, createdAt: r.createdAt.toISOString(),
  };
}

router.get("/cost-centers", requireAuth, async (req, res) => {
  const rows = await db.select().from(costCentersTable).where(eq(costCentersTable.userId, req.dbUser.id));
  res.json(rows.map(fmt));
});

router.post("/cost-centers", requireAuth, async (req, res) => {
  const { name, description, budget, color } = req.body;
  if (!name) { res.status(400).json({ error: "name é obrigatório" }); return; }
  const [row] = await db.insert(costCentersTable).values({
    userId: req.dbUser.id, name, description: description || null,
    budget: budget ? budget.toString() : null, color: color || "#6d28d9",
  }).returning();
  res.status(201).json(fmt(row));
});

router.patch("/cost-centers/:id", requireAuth, async (req, res) => {
  const { name, description, budget, color } = req.body;
  const [row] = await db.update(costCentersTable).set({
    ...(name !== undefined && { name }),
    ...(description !== undefined && { description }),
    ...(budget !== undefined && { budget: budget ? budget.toString() : null }),
    ...(color !== undefined && { color }),
  }).where(and(eq(costCentersTable.id, parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id)), eq(costCentersTable.userId, req.dbUser.id))).returning();
  if (!row) { res.status(404).json({ error: "Centro não encontrado" }); return; }
  res.json(fmt(row));
});

router.delete("/cost-centers/:id", requireAuth, async (req, res) => {
  await db.delete(costCentersTable).where(and(eq(costCentersTable.id, parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id)), eq(costCentersTable.userId, req.dbUser.id)));
  res.json({ success: true });
});

export default router;
