import { Router, type IRouter } from "express";
import { db, contractsTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";

const router: IRouter = Router();

function fmt(r: typeof contractsTable.$inferSelect) {
  return {
    id: r.id, clientId: r.clientId, clientName: r.clientName, title: r.title,
    description: r.description, value: parseFloat(r.value as string),
    startDate: r.startDate, endDate: r.endDate, status: r.status,
    renewalAlert: r.renewalAlert, notes: r.notes, createdAt: r.createdAt.toISOString(),
  };
}

router.get("/contracts", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const rows = await db.select().from(contractsTable).where(eq(contractsTable.userId, req.user.id)).orderBy(contractsTable.endDate);
  res.json(rows.map(fmt));
});

router.post("/contracts", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { clientId, clientName, title, description, value, startDate, endDate, status, renewalAlert, notes } = req.body;
  if (!clientName || !title || !startDate || !endDate) { res.status(400).json({ error: "Campos obrigatórios faltando" }); return; }
  const [row] = await db.insert(contractsTable).values({
    userId: req.user.id, clientId: clientId || null, clientName, title,
    description: description || null, value: (value || 0).toString(),
    startDate, endDate, status: status || "pending",
    renewalAlert: renewalAlert !== false, notes: notes || null,
  }).returning();
  res.status(201).json(fmt(row));
});

router.patch("/contracts/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  const updates: any = {};
  ["clientId", "clientName", "title", "description", "value", "startDate", "endDate", "status", "renewalAlert", "notes"].forEach(f => {
    if (req.body[f] !== undefined) updates[f] = f === "value" ? req.body[f].toString() : req.body[f];
  });
  const [row] = await db.update(contractsTable).set(updates).where(and(eq(contractsTable.id, id), eq(contractsTable.userId, req.user.id))).returning();
  if (!row) { res.status(404).json({ error: "Contrato não encontrado" }); return; }
  res.json(fmt(row));
});

router.delete("/contracts/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  await db.delete(contractsTable).where(and(eq(contractsTable.id, parseInt(req.params.id)), eq(contractsTable.userId, req.user.id)));
  res.json({ success: true });
});

export default router;
