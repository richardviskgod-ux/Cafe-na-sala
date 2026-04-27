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

router.get("/quotes", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const rows = await db.select().from(quotesTable)
    .where(eq(quotesTable.userId, req.user.id))
    .orderBy(desc(quotesTable.createdAt));
  res.json(rows.map(fmt));
});

router.post("/quotes", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { clientName, title, items, notes, validUntil } = req.body;
  if (!clientName || !title || !items?.length) {
    res.status(400).json({ error: "Campos obrigatórios faltando" }); return;
  }
  const [row] = await db.insert(quotesTable).values({
    userId: req.user.id, clientName, title,
    items: JSON.stringify(items),
    notes: notes || null,
    validUntil: validUntil ? new Date(validUntil) : null,
    status: "pending",
  }).returning();
  res.status(201).json(fmt(row));
});

router.patch("/quotes/:id/status", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  const { status } = req.body;
  if (!["pending", "accepted", "rejected"].includes(status)) {
    res.status(400).json({ error: "Status inválido" }); return;
  }
  const [row] = await db.update(quotesTable).set({ status })
    .where(and(eq(quotesTable.id, id), eq(quotesTable.userId, req.user.id))).returning();
  if (!row) { res.status(404).json({ error: "Não encontrado" }); return; }
  res.json(fmt(row));
});

router.delete("/quotes/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  await db.delete(quotesTable).where(and(eq(quotesTable.id, id), eq(quotesTable.userId, req.user.id)));
  res.json({ success: true });
});

export default router;
