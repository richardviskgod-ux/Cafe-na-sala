import { requireAuth } from "../middlewares/requireAuth";
import { Router, type IRouter } from "express";
import { db, visitsTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";

const router: IRouter = Router();

function fmt(r: typeof visitsTable.$inferSelect) {
  return {
    id: r.id, clientId: r.clientId, clientName: r.clientName,
    address: r.address, phone: r.phone, scheduledDate: r.scheduledDate,
    scheduledTime: r.scheduledTime, purpose: r.purpose, status: r.status,
    notes: r.notes, createdAt: r.createdAt.toISOString(),
  };
}

router.get("/visits", requireAuth, async (req, res) => {
  const rows = await db.select().from(visitsTable).where(eq(visitsTable.userId, req.dbUser.id)).orderBy(visitsTable.scheduledDate, visitsTable.scheduledTime);
  res.json(rows.map(fmt));
});

router.post("/visits", requireAuth, async (req, res) => {
  const { clientId, clientName, address, phone, scheduledDate, scheduledTime, purpose, status, notes } = req.body;
  if (!clientName || !scheduledDate || !purpose) { res.status(400).json({ error: "clientName, scheduledDate e purpose são obrigatórios" }); return; }
  const [row] = await db.insert(visitsTable).values({
    userId: req.dbUser.id, clientId: clientId || null, clientName, address: address || null,
    phone: phone || null, scheduledDate, scheduledTime: scheduledTime || "09:00",
    purpose, status: status || "scheduled", notes: notes || null,
  }).returning();
  res.status(201).json(fmt(row));
});

router.patch("/visits/:id", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const updates: any = {};
  const fields = ["clientId", "clientName", "address", "phone", "scheduledDate", "scheduledTime", "purpose", "status", "notes"];
  fields.forEach(f => { if (req.body[f] !== undefined) updates[f] = req.body[f] || null; });
  const [row] = await db.update(visitsTable).set(updates).where(and(eq(visitsTable.id, id), eq(visitsTable.userId, req.dbUser.id))).returning();
  if (!row) { res.status(404).json({ error: "Visita não encontrada" }); return; }
  res.json(fmt(row));
});

router.delete("/visits/:id", requireAuth, async (req, res) => {
  await db.delete(visitsTable).where(and(eq(visitsTable.id, parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id)), eq(visitsTable.userId, req.dbUser.id)));
  res.json({ success: true });
});

export default router;
