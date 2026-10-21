import { requireAuth } from "../middlewares/requireAuth";
import { Router } from "express";
import { addPointsToUser } from "./profile";
import { db, ordersTable, cashFlowTable } from "@workspace/db";
import { and, or, eq, desc } from "drizzle-orm";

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

router.get("/orders", requireAuth, async (req, res) => {
  const orders = await db.select().from(ordersTable)
    .where(or(eq(ordersTable.userId, req.dbUser.id), eq(ordersTable.userId, "__catalog__")))
    .orderBy(desc(ordersTable.createdAt));
  res.json(orders.map(fmt));
});

router.post("/orders", requireAuth, async (req, res) => {
  const { clientName, clientId, device, problem, service, price, notes } = req.body;
  if (!clientName || !device || !problem) {
    res.status(400).json({ error: "Cliente, aparelho e problema são obrigatórios" }); return;
  }
  const [order] = await db.insert(ordersTable).values({
    userId: req.dbUser.id,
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

router.patch("/orders/:id/status", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const { status } = req.body;
  const [updated] = await db.update(ordersTable).set({ status })
    .where(and(eq(ordersTable.id, id), or(eq(ordersTable.userId, req.dbUser.id), eq(ordersTable.userId, "__catalog__")))).returning();
  if (!updated) { res.status(404).json({ error: "Não encontrado" }); return; }

  // Auto-lançamento no Fluxo de Caixa ao marcar OS como "pronto" com valor
  if (status === "pronto" && parseFloat(updated.price) > 0) {
    await db.insert(cashFlowTable).values({
      userId: req.dbUser.id,
      type: "income",
      amount: updated.price,
      description: `OS #${id} pronta: ${updated.device} — ${updated.clientName}`,
      paymentMethod: "Dinheiro",
      category: "Serviços",
    });
    await addPointsToUser(req.dbUser.id, 5);
  }

  res.json(fmt(updated));
});

router.delete("/orders/:id", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  await db.delete(ordersTable).where(and(eq(ordersTable.id, id), or(eq(ordersTable.userId, req.dbUser.id), eq(ordersTable.userId, "__catalog__"))));
  res.json({ success: true });
});

export default router;
