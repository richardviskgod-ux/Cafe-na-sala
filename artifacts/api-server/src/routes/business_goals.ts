import { Router, type IRouter } from "express";
import { db, businessGoalsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

const router: IRouter = Router();

function fmt(r: typeof businessGoalsTable.$inferSelect) {
  return {
    id: r.id, title: r.title, description: r.description, category: r.category,
    targetValue: parseFloat(r.targetValue as string),
    currentValue: parseFloat(r.currentValue as string),
    unit: r.unit, startDate: r.startDate, endDate: r.endDate, status: r.status,
    createdAt: r.createdAt.toISOString(),
  };
}

router.get("/goals", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const rows = await db.select().from(businessGoalsTable).where(eq(businessGoalsTable.userId, req.user.id));
  res.json(rows.map(fmt));
});

router.post("/goals", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { title, description, category, targetValue, currentValue, unit, startDate, endDate, status } = req.body;
  if (!title || !targetValue || !startDate || !endDate) { res.status(400).json({ error: "Campos obrigatórios faltando" }); return; }
  const [row] = await db.insert(businessGoalsTable).values({
    userId: req.user.id, title, description: description || null, category: category || "Outro",
    targetValue: targetValue.toString(), currentValue: (currentValue || 0).toString(),
    unit: unit || "R$", startDate, endDate, status: status || "active",
  }).returning();
  res.status(201).json(fmt(row));
});

router.patch("/goals/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  const updates: any = {};
  ["title", "description", "category", "targetValue", "currentValue", "unit", "startDate", "endDate", "status"].forEach(f => {
    if (req.body[f] !== undefined) {
      updates[f] = (f === "targetValue" || f === "currentValue") ? req.body[f].toString() : req.body[f];
    }
  });
  const [row] = await db.update(businessGoalsTable).set(updates).where(and(eq(businessGoalsTable.id, id), eq(businessGoalsTable.userId, req.user.id))).returning();
  if (!row) { res.status(404).json({ error: "Meta não encontrada" }); return; }
  res.json(fmt(row));
});

router.delete("/goals/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  await db.delete(businessGoalsTable).where(and(eq(businessGoalsTable.id, parseInt(req.params.id)), eq(businessGoalsTable.userId, req.user.id)));
  res.json({ success: true });
});

export default router;
