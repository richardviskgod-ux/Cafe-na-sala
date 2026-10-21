import { requireAuth } from "../middlewares/requireAuth";
import { Router, type IRouter } from "express";
import { db, deliveriesTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";

const router: IRouter = Router();

function fmt(r: typeof deliveriesTable.$inferSelect) {
  return {
    id: r.id, clientId: r.clientId, clientName: r.clientName, address: r.address,
    phone: r.phone, products: r.products, amount: parseFloat(r.amount as string),
    driver: r.driver, scheduledDate: r.scheduledDate, scheduledTime: r.scheduledTime,
    status: r.status, notes: r.notes, saleId: r.saleId, createdAt: r.createdAt.toISOString(),
  };
}

router.get("/deliveries", requireAuth, async (req, res) => {
  const rows = await db.select().from(deliveriesTable).where(eq(deliveriesTable.userId, req.dbUser.id)).orderBy(deliveriesTable.scheduledDate, deliveriesTable.scheduledTime);
  res.json(rows.map(fmt));
});

router.post("/deliveries", requireAuth, async (req, res) => {
  const { clientId, clientName, address, phone, products, amount, driver, scheduledDate, scheduledTime, status, notes, saleId } = req.body;
  if (!clientName || !address || !products || !scheduledDate) { res.status(400).json({ error: "Campos obrigatórios faltando" }); return; }
  const [row] = await db.insert(deliveriesTable).values({
    userId: req.dbUser.id, clientId: clientId || null, clientName, address, phone: phone || null,
    products, amount: (amount || 0).toString(), driver: driver || null,
    scheduledDate, scheduledTime: scheduledTime || "08:00", status: status || "pending",
    notes: notes || null, saleId: saleId || null,
  }).returning();
  res.status(201).json(fmt(row));
});

router.patch("/deliveries/:id", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const updates: any = {};
  ["clientId", "clientName", "address", "phone", "products", "amount", "driver", "scheduledDate", "scheduledTime", "status", "notes", "saleId"].forEach(f => {
    if (req.body[f] !== undefined) updates[f] = f === "amount" ? req.body[f].toString() : req.body[f];
  });
  const [row] = await db.update(deliveriesTable).set(updates).where(and(eq(deliveriesTable.id, id), eq(deliveriesTable.userId, req.dbUser.id))).returning();
  if (!row) { res.status(404).json({ error: "Entrega não encontrada" }); return; }
  res.json(fmt(row));
});

router.delete("/deliveries/:id", requireAuth, async (req, res) => {
  await db.delete(deliveriesTable).where(and(eq(deliveriesTable.id, parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id)), eq(deliveriesTable.userId, req.dbUser.id)));
  res.json({ success: true });
});

export default router;
