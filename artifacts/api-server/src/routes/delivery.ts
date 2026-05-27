import { Router, type IRouter } from "express";
import { db, deliveryOrdersTable } from "@workspace/db";
import { and, eq, desc } from "drizzle-orm";
import { logAudit } from "../lib/audit";

const router: IRouter = Router();

function fmt(o: typeof deliveryOrdersTable.$inferSelect) {
  return {
    id: o.id,
    clientName: o.clientName,
    clientPhone: o.clientPhone,
    address: o.address,
    items: o.items,
    totalValue: parseFloat(o.totalValue),
    deliveryFee: parseFloat(o.deliveryFee),
    paymentMethod: o.paymentMethod,
    status: o.status,
    delivererId: o.delivererId,
    notes: o.notes,
    createdAt: o.createdAt.toISOString(),
    updatedAt: o.updatedAt.toISOString(),
  };
}

router.get("/delivery", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const rows = await db.select().from(deliveryOrdersTable)
    .where(eq(deliveryOrdersTable.userId, req.user.id))
    .orderBy(desc(deliveryOrdersTable.createdAt));
  res.json(rows.map(fmt));
});

router.post("/delivery", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { clientName, clientPhone, address, items, totalValue, deliveryFee, paymentMethod, notes } = req.body;
  if (!clientName || !address || !items) {
    res.status(400).json({ error: "clientName, address e items são obrigatórios" }); return;
  }
  const [row] = await db.insert(deliveryOrdersTable).values({
    userId: req.user.id,
    clientName, clientPhone: clientPhone || null, address, items,
    totalValue: String(parseFloat(totalValue ?? "0")),
    deliveryFee: String(parseFloat(deliveryFee ?? "0")),
    paymentMethod: paymentMethod || "Dinheiro",
    notes: notes || null,
    status: "recebido",
  }).returning();
  await logAudit({ userId: req.user.id, action: "CREATE", entity: "delivery", entityId: row.id, description: `Pedido delivery criado para ${clientName}`, details: { address, totalValue, items } });
  res.status(201).json(fmt(row));
});

router.patch("/delivery/:id/status", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  const { status } = req.body;
  if (!status) { res.status(400).json({ error: "Status obrigatório" }); return; }
  const [row] = await db.update(deliveryOrdersTable)
    .set({ status, updatedAt: new Date() })
    .where(and(eq(deliveryOrdersTable.id, id), eq(deliveryOrdersTable.userId, req.user.id)))
    .returning();
  if (!row) { res.status(404).json({ error: "Pedido não encontrado" }); return; }
  await logAudit({ userId: req.user.id, action: "UPDATE", entity: "delivery", entityId: id, description: `Status do pedido #${id} alterado para "${status}"` });
  res.json(fmt(row));
});

router.patch("/delivery/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  const { clientName, clientPhone, address, items, totalValue, deliveryFee, paymentMethod, notes, delivererId } = req.body;
  const [row] = await db.update(deliveryOrdersTable)
    .set({ clientName, clientPhone: clientPhone || null, address, items, totalValue: String(parseFloat(totalValue ?? "0")), deliveryFee: String(parseFloat(deliveryFee ?? "0")), paymentMethod, notes: notes || null, delivererId: delivererId || null, updatedAt: new Date() })
    .where(and(eq(deliveryOrdersTable.id, id), eq(deliveryOrdersTable.userId, req.user.id)))
    .returning();
  if (!row) { res.status(404).json({ error: "Pedido não encontrado" }); return; }
  res.json(fmt(row));
});

router.delete("/delivery/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  await db.delete(deliveryOrdersTable).where(and(eq(deliveryOrdersTable.id, id), eq(deliveryOrdersTable.userId, req.user.id)));
  await logAudit({ userId: req.user.id, action: "DELETE", entity: "delivery", entityId: id, description: `Pedido delivery #${id} removido` });
  res.json({ success: true });
});

export default router;
