import { requireAuth } from "../middlewares/requireAuth";
import { Router, type IRouter } from "express";
import { db, serviceOrdersTable, cashFlowTable, clientsTable, traceUnitsTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";

const router: IRouter = Router();

function fmt(s: typeof serviceOrdersTable.$inferSelect) {
  return {
    id: s.id, orderNumber: s.orderNumber, clientId: s.clientId,
    clientName: s.clientName, clientPhone: s.clientPhone,
    status: s.status, serviceType: s.serviceType,
    description: s.description, diagnosis: s.diagnosis, resolution: s.resolution,
    price: parseFloat(s.price || "0"), estimatedDelivery: s.estimatedDelivery,
    deliveredAt: s.deliveredAt, technicianName: s.technicianName,
    priority: s.priority, notes: s.notes,
    createdAt: s.createdAt.toISOString(), updatedAt: s.updatedAt.toISOString(),
  };
}

router.get("/service-orders", requireAuth, async (req, res) => {
  const rows = await db.select().from(serviceOrdersTable)
    .where(eq(serviceOrdersTable.userId, req.dbUser.id)).orderBy(desc(serviceOrdersTable.createdAt));
  res.json(rows.map(fmt));
});

router.post("/service-orders", requireAuth, async (req, res) => {
  const { clientId, clientName, clientPhone, serviceType, description, price, estimatedDelivery, technicianName, priority, notes } = req.body;
  if (clientId !== undefined && (!Number.isSafeInteger(clientId) || clientId < 1)) {
    res.status(400).json({ error: "Cliente cadastrado inválido" }); return;
  }
  const [client] = clientId === undefined ? [] : await db.select().from(clientsTable)
    .where(and(eq(clientsTable.id, clientId), eq(clientsTable.userId, req.dbUser.id)));
  if (clientId !== undefined && !client) { res.status(404).json({ error: "Cliente não encontrado nesta conta" }); return; }
  const orderNumber = `OS-${Date.now().toString().slice(-6)}`;
  const [row] = await db.insert(serviceOrdersTable).values({
    userId: req.dbUser.id, orderNumber, clientId: client?.id ?? null, clientName: clientName || client?.name || null,
    clientPhone: clientPhone || client?.phone || null, serviceType: serviceType || null,
    description: description || null, price: price ? String(parseFloat(price)) : "0",
    estimatedDelivery: estimatedDelivery || null, technicianName: technicianName || null,
    priority: priority || "medium", notes: notes || null,
  }).returning();
  res.status(201).json(fmt(row));
});

router.patch("/service-orders/:id", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const { status, diagnosis, resolution, price, deliveredAt, technicianName, notes, estimatedDelivery } = req.body;

  const [before] = await db.select().from(serviceOrdersTable)
    .where(and(eq(serviceOrdersTable.id, id), eq(serviceOrdersTable.userId, req.dbUser.id)));
  if (!before) { res.status(404).json({ error: "Ordem não encontrada" }); return; }
  const clientId = req.body.clientId;
  if (clientId !== undefined && (!Number.isSafeInteger(clientId) || clientId < 1)) {
    res.status(400).json({ error: "Cliente cadastrado inválido" }); return;
  }
  const [client] = clientId === undefined ? [] : await db.select().from(clientsTable)
    .where(and(eq(clientsTable.id, clientId), eq(clientsTable.userId, req.dbUser.id)));
  if (clientId !== undefined && !client) { res.status(404).json({ error: "Cliente não encontrado nesta conta" }); return; }
  if (client && client.id !== before.clientId) {
    const [linkedUnit] = await db.select({ id: traceUnitsTable.id }).from(traceUnitsTable)
      .where(and(eq(traceUnitsTable.serviceOrderId, id), eq(traceUnitsTable.userId, req.dbUser.id))).limit(1);
    if (linkedUnit) { res.status(409).json({ error: "Esta OS já possui peças vinculadas. Preserve o cliente e o histórico da instalação." }); return; }
  }

  const [row] = await db.update(serviceOrdersTable).set({
    status, diagnosis, resolution, clientId: client?.id,
    clientName: client?.name, clientPhone: client?.phone,
    price: price !== undefined ? String(parseFloat(price)) : undefined,
    deliveredAt, technicianName, notes, estimatedDelivery, updatedAt: new Date(),
  }).where(and(eq(serviceOrdersTable.id, id), eq(serviceOrdersTable.userId, req.dbUser.id))).returning();
  if (!row) { res.status(404).json({ error: "Ordem não encontrada" }); return; }

  const finalStatus = status ?? row.status;
  const wasNotDone = before.status !== "entregue" && before.status !== "concluído";
  const isNowDone = finalStatus === "entregue" || finalStatus === "concluído";
  const finalPrice = parseFloat(price ?? row.price ?? "0");

  if (wasNotDone && isNowDone && finalPrice > 0) {
    await db.insert(cashFlowTable).values({
      userId: req.dbUser.id,
      type: "income",
      amount: String(finalPrice),
      description: `OS ${row.orderNumber}${row.clientName ? ` — ${row.clientName}` : ""}${row.serviceType ? ` (${row.serviceType})` : ""}`,
      paymentMethod: "Dinheiro",
      category: "Serviços",
    });
  }

  res.json(fmt(row));
});

router.delete("/service-orders/:id", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  await db.delete(serviceOrdersTable).where(and(eq(serviceOrdersTable.id, id), eq(serviceOrdersTable.userId, req.dbUser.id)));
  res.json({ success: true });
});

export default router;
