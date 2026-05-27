import { Router, type IRouter } from "express";
import { db, goalsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

const router: IRouter = Router();

function fmt(g: typeof goalsTable.$inferSelect) {
  return {
    id: g.id,
    type: g.type,
    period: g.period,
    targetValue: parseFloat(g.targetValue),
    label: g.label,
    createdAt: g.createdAt.toISOString(),
  };
}

router.get("/goals", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const rows = await db.select().from(goalsTable).where(eq(goalsTable.userId, req.user.id));
  res.json(rows.map(fmt));
});

router.post("/goals", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { type, period, targetValue, label } = req.body;
  if (!type || !targetValue) { res.status(400).json({ error: "type e targetValue são obrigatórios" }); return; }
  const [row] = await db.insert(goalsTable).values({
    userId: req.user.id, type, period: period || "monthly",
    targetValue: String(parseFloat(targetValue)), label: label || null,
  }).returning();
  res.status(201).json(fmt(row));
});

router.patch("/goals/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  const { type, period, targetValue, label } = req.body;
  const [row] = await db.update(goalsTable).set({
    type, period, targetValue: targetValue ? String(parseFloat(targetValue)) : undefined,
    label: label || null, updatedAt: new Date(),
  }).where(and(eq(goalsTable.id, id), eq(goalsTable.userId, req.user.id))).returning();
  if (!row) { res.status(404).json({ error: "Meta não encontrada" }); return; }
  res.json(fmt(row));
});

router.delete("/goals/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  await db.delete(goalsTable).where(and(eq(goalsTable.id, id), eq(goalsTable.userId, req.user.id)));
  res.json({ success: true });
});

export default router;
