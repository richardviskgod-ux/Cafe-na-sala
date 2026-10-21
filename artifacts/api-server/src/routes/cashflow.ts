import { requireAuth } from "../middlewares/requireAuth";
import { Router, type IRouter } from "express";
import { db, cashFlowTable } from "@workspace/db";
import { and, eq, desc, isNull } from "drizzle-orm";

const router: IRouter = Router();

function fmt(c: typeof cashFlowTable.$inferSelect) {
  return {
    id: c.id,
    type: c.type,
    amount: parseFloat(c.amount),
    description: c.description,
    paymentMethod: c.paymentMethod,
    category: c.category,
    source: c.source ?? null,
    date: c.date.toISOString(),
    dateFormatted: c.date.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }),
  };
}

router.get("/cashflow", requireAuth, async (req, res) => {
  const rows = await db.select().from(cashFlowTable)
    .where(eq(cashFlowTable.userId, req.dbUser.id))
    .orderBy(desc(cashFlowTable.date));
  res.json(rows.map(fmt));
});

router.post("/cashflow", requireAuth, async (req, res) => {
  const { type, amount, description, paymentMethod, category, source } = req.body;
  if (!type || !amount || !description) { res.status(400).json({ error: "Campos obrigatórios faltando" }); return; }
  const [row] = await db.insert(cashFlowTable).values({
    userId: req.dbUser.id,
    type,
    amount: String(parseFloat(amount)),
    description,
    paymentMethod: paymentMethod || "Dinheiro",
    category: category || "Geral",
    source: source || null,
  }).returning();
  res.status(201).json(fmt(row));
});

router.delete("/cashflow/:id", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const [removed] = await db.delete(cashFlowTable).where(and(
    eq(cashFlowTable.id, id), eq(cashFlowTable.userId, req.dbUser.id), isNull(cashFlowTable.operationKey),
  )).returning();
  if (!removed) {
    const [existing] = await db.select().from(cashFlowTable).where(and(eq(cashFlowTable.id, id), eq(cashFlowTable.userId, req.dbUser.id)));
    if (existing?.operationKey) {
      res.status(409).json({ error: "Lançamento vinculado: cancele a venda ou desfaça o pagamento na origem" }); return;
    }
  }
  res.json({ success: true });
});

export default router;
