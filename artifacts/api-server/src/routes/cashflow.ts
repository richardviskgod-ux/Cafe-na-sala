import { Router, type IRouter } from "express";
import { db, cashFlowTable } from "@workspace/db";
import { and, eq, desc } from "drizzle-orm";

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

router.get("/cashflow", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const rows = await db.select().from(cashFlowTable)
    .where(eq(cashFlowTable.userId, req.user.id))
    .orderBy(desc(cashFlowTable.date));
  res.json(rows.map(fmt));
});

router.post("/cashflow", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { type, amount, description, paymentMethod, category, source } = req.body;
  if (!type || !amount || !description) { res.status(400).json({ error: "Campos obrigatórios faltando" }); return; }
  const [row] = await db.insert(cashFlowTable).values({
    userId: req.user.id,
    type,
    amount: String(parseFloat(amount)),
    description,
    paymentMethod: paymentMethod || "Dinheiro",
    category: category || "Geral",
    source: source || null,
  }).returning();
  res.status(201).json(fmt(row));
});

router.delete("/cashflow/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  await db.delete(cashFlowTable).where(and(eq(cashFlowTable.id, id), eq(cashFlowTable.userId, req.user.id)));
  res.json({ success: true });
});

export default router;
