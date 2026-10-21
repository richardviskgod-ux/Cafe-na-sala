import { requireAuth } from "../middlewares/requireAuth";
import { Router, type IRouter } from "express";
import { db, quotesTable } from "@workspace/db";
import { and, eq, desc } from "drizzle-orm";

const router: IRouter = Router();

function fmt(q: typeof quotesTable.$inferSelect) {
  return {
    id: q.id,
    clientName: q.clientName,
    title: q.title,
    items: JSON.parse(q.items),
    notes: q.notes,
    validUntil: q.validUntil ? q.validUntil.toISOString() : null,
    validUntilFormatted: q.validUntil ? q.validUntil.toLocaleDateString("pt-BR") : null,
    status: q.status,
    createdAt: q.createdAt.toISOString(),
    createdAtFormatted: q.createdAt.toLocaleDateString("pt-BR"),
    total: JSON.parse(q.items).reduce((acc: number, item: any) => acc + item.quantity * item.unitPrice, 0),
  };
}

router.get("/quotes", requireAuth, async (req, res) => {
  const rows = await db.select().from(quotesTable)
    .where(eq(quotesTable.userId, req.dbUser.id))
    .orderBy(desc(quotesTable.createdAt));
  res.json(rows.map(fmt));
});

router.post("/quotes", requireAuth, async (req, res) => {
  const { clientName, title, items, notes, validUntil } = req.body;
  if (!clientName || !title || !items?.length) {
    res.status(400).json({ error: "Campos obrigatórios faltando" }); return;
  }
  const [row] = await db.insert(quotesTable).values({
    userId: req.dbUser.id, clientName, title,
    items: JSON.stringify(items),
    notes: notes || null,
    validUntil: validUntil ? new Date(validUntil) : null,
    status: "pending",
  }).returning();
  res.status(201).json(fmt(row));
});

router.patch("/quotes/:id/status", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const { status } = req.body;
  if (!["pending", "accepted", "rejected"].includes(status)) {
    res.status(400).json({ error: "Status inválido" }); return;
  }
  const [row] = await db.update(quotesTable).set({ status })
    .where(and(eq(quotesTable.id, id), eq(quotesTable.userId, req.dbUser.id))).returning();
  if (!row) { res.status(404).json({ error: "Não encontrado" }); return; }
  res.json(fmt(row));
});

router.delete("/quotes/:id", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  await db.delete(quotesTable).where(and(eq(quotesTable.id, id), eq(quotesTable.userId, req.dbUser.id)));
  res.json({ success: true });
});

export default router;
