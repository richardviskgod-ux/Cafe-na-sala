import { requireAuth } from "../middlewares/requireAuth";
import { Router, type IRouter } from "express";
import { db, billsTable } from "@workspace/db";
import { and, eq, desc } from "drizzle-orm";
import { setBillPaid, deleteBill } from "../lib/financial-operations";
import { financialHandler, financialId } from "../lib/financial-http";
import { billIsOverdue, BILL_TIME_ZONE } from "../lib/bill-dates";

const router: IRouter = Router();

function fmt(b: typeof billsTable.$inferSelect) {
  return {
    id: b.id,
    type: b.type,
    description: b.description,
    amount: parseFloat(b.amount),
    dueDate: b.dueDate.toISOString(),
    dueDateFormatted: b.dueDate.toLocaleDateString("pt-BR", { timeZone: BILL_TIME_ZONE }),
    paidAt: b.paidAt ? b.paidAt.toISOString() : null,
    category: b.category,
    clientName: b.clientName,
    notes: b.notes,
    overdue: billIsOverdue(b.dueDate, b.paidAt),
  };
}

router.get("/bills", requireAuth, async (req, res) => {
  const rows = await db.select().from(billsTable)
    .where(eq(billsTable.userId, req.dbUser.id))
    .orderBy(desc(billsTable.dueDate));
  res.json(rows.map(fmt));
});

router.post("/bills", requireAuth, async (req, res) => {
  const { type, description, amount, dueDate, category, clientName, notes } = req.body;
  if (!type || !description || !amount || !dueDate) {
    res.status(400).json({ error: "Campos obrigatórios faltando" }); return;
  }
  if (!["payable", "receivable"].includes(type) || !Number.isFinite(Number(amount)) ||
      Number(amount) <= 0 || Number(amount) > 99999999.99 || Number.isNaN(new Date(dueDate).getTime())) {
    res.status(400).json({ error: "Tipo, valor ou vencimento inválido" }); return;
  }
  const [row] = await db.insert(billsTable).values({
    userId: req.dbUser.id, type, description,
    amount: String(parseFloat(amount)),
    dueDate: new Date(dueDate),
    category: category || null,
    clientName: clientName || null,
    notes: notes || null,
  }).returning();
  res.status(201).json(fmt(row));
});

router.patch("/bills/:id/pay", requireAuth, financialHandler(async (req, res) => {
  const row = await setBillPaid(req.dbUser.id, financialId(req.params.id), true);
  res.json(fmt(row));
}));

router.patch("/bills/:id/unpay", requireAuth, financialHandler(async (req, res) => {
  const row = await setBillPaid(req.dbUser.id, financialId(req.params.id), false);
  res.json(fmt(row));
}));

router.delete("/bills/:id", requireAuth, financialHandler(async (req, res) => {
  await deleteBill(req.dbUser.id, financialId(req.params.id));
  res.json({ success: true });
}));

export default router;
