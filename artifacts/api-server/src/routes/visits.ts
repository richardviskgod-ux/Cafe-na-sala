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

router.get("/visits", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const rows = await db.select().from(visitsTable).where(eq(visitsTable.userId, req.user.id)).orderBy(visitsTable.scheduledDate, visitsTable.scheduledTime);
  res.json(rows.map(fmt));
});

router.post("/visits", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { clientId, clientName, address, phone, scheduledDate, scheduledTime, purpose, status, notes } = req.body;
  if (!clientName || !scheduledDate || !purpose) { res.status(400).json({ error: "clientName, scheduledDate e purpose são obrigatórios" }); return; }
  const [row] = await db.insert(visitsTable).values({
    userId: req.user.id, clientId: clientId || null, clientName, address: address || null,
    phone: phone || null, scheduledDate, scheduledTime: scheduledTime || "09:00",
    purpose, status: status || "scheduled", notes: notes || null,
  }).returning();
  res.status(201).json(fmt(row));
});

router.patch("/visits/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  const updates: any = {};
  const fields = ["clientId", "clientName", "address", "phone", "scheduledDate", "scheduledTime", "purpose", "status", "notes"];
  fields.forEach(f => { if (req.body[f] !== undefined) updates[f] = req.body[f] || null; });
  const [row] = await db.update(visitsTable).set(updates).where(and(eq(visitsTable.id, id), eq(visitsTable.userId, req.user.id))).returning();
  if (!row) { res.status(404).json({ error: "Visita não encontrada" }); return; }
  res.json(fmt(row));
});

router.delete("/visits/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  await db.delete(visitsTable).where(and(eq(visitsTable.id, parseInt(req.params.id)), eq(visitsTable.userId, req.user.id)));
  res.json({ success: true });
});

export default router;
