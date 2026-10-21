import { requireAuth } from "../middlewares/requireAuth";
import { Router, type IRouter } from "express";
import { db, cashflowProjectionsTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";

const router: IRouter = Router();

function fmt(r: typeof cashflowProjectionsTable.$inferSelect) {
  return {
    id: r.id, description: r.description, type: r.type,
    amount: parseFloat(r.amount as string), dueDate: r.dueDate,
    category: r.category, recurring: r.recurring, status: r.status,
    notes: r.notes, createdAt: r.createdAt.toISOString(),
  };
}

router.get("/cashflow-projections", requireAuth, async (req, res) => {
  const rows = await db.select().from(cashflowProjectionsTable)
    .where(eq(cashflowProjectionsTable.userId, req.dbUser.id))
    .orderBy(cashflowProjectionsTable.dueDate);
  res.json(rows.map(fmt));
});

router.post("/cashflow-projections", requireAuth, async (req, res) => {
  const { description, type, amount, dueDate, category, recurring, status, notes } = req.body;
  if (!description || !amount || !dueDate) { res.status(400).json({ error: "description, amount e dueDate são obrigatórios" }); return; }
  const [row] = await db.insert(cashflowProjectionsTable).values({
    userId: req.dbUser.id, description, type: type || "income",
    amount: amount.toString(), dueDate, category: category || "Outros",
    recurring: recurring || false, status: status || "pending", notes: notes || null,
  }).returning();
  res.status(201).json(fmt(row));
});

router.patch("/cashflow-projections/:id", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const { description, type, amount, dueDate, category, recurring, status, notes } = req.body;
  const [row] = await db.update(cashflowProjectionsTable).set({
    ...(description !== undefined && { description }),
    ...(type !== undefined && { type }),
    ...(amount !== undefined && { amount: amount.toString() }),
    ...(dueDate !== undefined && { dueDate }),
    ...(category !== undefined && { category }),
    ...(recurring !== undefined && { recurring }),
    ...(status !== undefined && { status }),
    ...(notes !== undefined && { notes }),
  }).where(and(eq(cashflowProjectionsTable.id, id), eq(cashflowProjectionsTable.userId, req.dbUser.id))).returning();
  if (!row) { res.status(404).json({ error: "Projeção não encontrada" }); return; }
  res.json(fmt(row));
});

router.delete("/cashflow-projections/:id", requireAuth, async (req, res) => {
  await db.delete(cashflowProjectionsTable)
    .where(and(eq(cashflowProjectionsTable.id, parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id)), eq(cashflowProjectionsTable.userId, req.dbUser.id)));
  res.json({ success: true });
});

export default router;
