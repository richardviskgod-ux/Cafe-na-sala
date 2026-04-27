import { Router } from "express";
import { db, ordersTable } from "@workspace/db";
import { and, eq, desc } from "drizzle-orm";

const router = Router();

function fmt(o: typeof ordersTable.$inferSelect) {
  return {
    id: o.id,
    clientId: o.clientId,
    clientName: o.clientName,
    device: o.device,
    problem: o.problem,
    service: o.service,
    price: parseFloat(o.price),
    status: o.status,
    notes: o.notes,
    createdAt: o.createdAt.toISOString(),
    createdAtFormatted: o.createdAt.toLocaleDateString("pt-BR"),
  };
}

router.get("/orders", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const orders = await db.select().from(ordersTable)
    .where(eq(ordersTable.userId, req.user.id))
    .orderBy(desc(ordersTable.createdAt));
  res.json(orders.map(fmt));
});

router.post("/orders", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { clientName, clientId, device, problem, service, price, notes } = req.body;
  if (!clientName || !device || !problem) {
    res.status(400).json({ error: "Cliente, aparelho e problema são obrigatórios" }); return;
  }
  const [order] = await db.insert(ordersTable).values({
    userId: req.user.id,
    clientId: clientId ?? null,
    clientName: clientName,
    device,
    problem,
    service: service || "",
    price: String(parseFloat(price ?? "0")),
    notes: notes || null,
  }).returning();
  res.status(201).json(fmt(order));
});

router.patch("/orders/:id/status", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  const { status } = req.body;
  const [updated] = await db.update(ordersTable).set({ status })
    .where(and(eq(ordersTable.id, id), eq(ordersTable.userId, req.user.id))).returning();
  if (!updated) { res.status(404).json({ error: "Não encontrado" }); return; }
  res.json(fmt(updated));
});

router.delete("/orders/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  await db.delete(ordersTable).where(and(eq(ordersTable.id, id), eq(ordersTable.userId, req.user.id)));
  res.json({ success: true });
});

export default router;
