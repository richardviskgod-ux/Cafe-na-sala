import { Router, type IRouter } from "express";
import { db, expensesTable, cashFlowTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";

const router: IRouter = Router();

function fmt(e: typeof expensesTable.$inferSelect) {
  return {
    id: e.id,
    category: e.category,
    description: e.description,
    amount: parseFloat(e.amount),
    date: e.date,
    paymentMethod: e.paymentMethod,
    supplierId: e.supplierId,
    supplierName: e.supplierName,
    notes: e.notes,
    recurring: e.recurring,
    recurringCycle: e.recurringCycle,
    createdAt: e.createdAt.toISOString(),
  };
}

router.get("/expenses", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const rows = await db.select().from(expensesTable)
    .where(eq(expensesTable.userId, req.user.id))
    .orderBy(desc(expensesTable.date));
  res.json(rows.map(fmt));
});

router.post("/expenses", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { category, description, amount, date, paymentMethod, supplierId, supplierName, notes, recurring, recurringCycle } = req.body;
  if (!category || !description || !amount || !date) {
    res.status(400).json({ error: "category, description, amount e date são obrigatórios" }); return;
  }
  const [row] = await db.insert(expensesTable).values({
    userId: req.user.id, category, description, amount: String(parseFloat(amount)),
    date, paymentMethod: paymentMethod || null, supplierId: supplierId || null,
    supplierName: supplierName || null, notes: notes || null,
    recurring: !!recurring, recurringCycle: recurringCycle || null,
  }).returning();

  // Auto-lançamento no Fluxo de Caixa
  await db.insert(cashFlowTable).values({
    userId: req.user.id,
    type: "expense",
    amount: String(parseFloat(amount)),
    description: `Despesa: ${description}${supplierName ? ` — ${supplierName}` : ""}`,
    paymentMethod: paymentMethod || "Dinheiro",
    category: category,
    date: new Date(date),
  });

  res.status(201).json(fmt(row));
});

router.patch("/expenses/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  const { category, description, amount, date, paymentMethod, notes } = req.body;
  const [row] = await db.update(expensesTable).set({
    category, description, amount: amount ? String(parseFloat(amount)) : undefined,
    date, paymentMethod: paymentMethod || null, notes: notes || null,
  }).where(and(eq(expensesTable.id, id), eq(expensesTable.userId, req.user.id))).returning();
  if (!row) { res.status(404).json({ error: "Despesa não encontrada" }); return; }
  res.json(fmt(row));
});

router.delete("/expenses/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  await db.delete(expensesTable).where(and(eq(expensesTable.id, id), eq(expensesTable.userId, req.user.id)));
  res.json({ success: true });
});

export default router;
