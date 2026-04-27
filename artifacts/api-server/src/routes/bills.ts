import { Router, type IRouter } from "express";
import { db, billsTable, cashFlowTable } from "@workspace/db";
import { and, eq, desc } from "drizzle-orm";

const router: IRouter = Router();

function fmt(b: typeof billsTable.$inferSelect) {
  return {
    id: b.id,
    type: b.type,
    description: b.description,
    amount: parseFloat(b.amount),
    dueDate: b.dueDate.toISOString(),
    dueDateFormatted: b.dueDate.toLocaleDateString("pt-BR"),
    paidAt: b.paidAt ? b.paidAt.toISOString() : null,
    category: b.category,
    clientName: b.clientName,
    notes: b.notes,
    overdue: !b.paidAt && b.dueDate < new Date(),
  };
}

router.get("/bills", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const rows = await db.select().from(billsTable)
    .where(eq(billsTable.userId, req.user.id))
    .orderBy(desc(billsTable.dueDate));
  res.json(rows.map(fmt));
});

router.post("/bills", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { type, description, amount, dueDate, category, clientName, notes } = req.body;
  if (!type || !description || !amount || !dueDate) {
    res.status(400).json({ error: "Campos obrigatórios faltando" }); return;
  }
  const [row] = await db.insert(billsTable).values({
    userId: req.user.id, type, description,
    amount: String(parseFloat(amount)),
    dueDate: new Date(dueDate),
    category: category || null,
    clientName: clientName || null,
    notes: notes || null,
  }).returning();
  res.status(201).json(fmt(row));
});

router.patch("/bills/:id/pay", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  const [row] = await db.update(billsTable).set({ paidAt: new Date() })
    .where(and(eq(billsTable.id, id), eq(billsTable.userId, req.user.id))).returning();
  if (!row) { res.status(404).json({ error: "Não encontrado" }); return; }

  // Auto-lançamento no Fluxo de Caixa
  await db.insert(cashFlowTable).values({
    userId: row.userId,
    type: row.type === "payable" ? "expense" : "income",
    amount: row.amount,
    description: `${row.type === "payable" ? "Pagamento" : "Recebimento"}: ${row.description}${row.clientName ? ` — ${row.clientName}` : ""}`,
    paymentMethod: "Dinheiro",
    category: row.category || "Contas",
  });

  res.json(fmt(row));
});

router.patch("/bills/:id/unpay", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  const [row] = await db.update(billsTable).set({ paidAt: null })
    .where(and(eq(billsTable.id, id), eq(billsTable.userId, req.user.id))).returning();
  if (!row) { res.status(404).json({ error: "Não encontrado" }); return; }
  res.json(fmt(row));
});

router.delete("/bills/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  await db.delete(billsTable).where(and(eq(billsTable.id, id), eq(billsTable.userId, req.user.id)));
  res.json({ success: true });
});

export default router;
