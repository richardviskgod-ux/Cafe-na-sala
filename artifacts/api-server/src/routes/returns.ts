import { Router, type IRouter } from "express";
import { db, returnsTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";

const router: IRouter = Router();

function fmt(r: typeof returnsTable.$inferSelect) {
  return {
    id: r.id, saleId: r.saleId, clientName: r.clientName, productName: r.productName,
    quantity: r.quantity, amount: parseFloat(r.amount as string),
    reason: r.reason, resolution: r.resolution, status: r.status,
    notes: r.notes, createdAt: r.createdAt.toISOString(),
  };
}

router.get("/returns", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const rows = await db.select().from(returnsTable).where(eq(returnsTable.userId, req.user.id)).orderBy(desc(returnsTable.createdAt));
  res.json(rows.map(fmt));
});

router.post("/returns", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { saleId, clientName, productName, quantity, amount, reason, resolution, status, notes } = req.body;
  if (!clientName || !productName || !reason || !resolution) { res.status(400).json({ error: "Campos obrigatórios faltando" }); return; }
  const [row] = await db.insert(returnsTable).values({
    userId: req.user.id, saleId: saleId || null, clientName, productName,
    quantity: quantity || 1, amount: (amount || 0).toString(),
    reason, resolution, status: status || "pending", notes: notes || null,
  }).returning();
  res.status(201).json(fmt(row));
});

router.patch("/returns/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  const updates: any = {};
  ["saleId", "clientName", "productName", "quantity", "amount", "reason", "resolution", "status", "notes"].forEach(f => {
    if (req.body[f] !== undefined) updates[f] = f === "amount" ? req.body[f].toString() : req.body[f];
  });
  const [row] = await db.update(returnsTable).set(updates).where(and(eq(returnsTable.id, id), eq(returnsTable.userId, req.user.id))).returning();
  if (!row) { res.status(404).json({ error: "Devolução não encontrada" }); return; }
  res.json(fmt(row));
});

router.delete("/returns/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  await db.delete(returnsTable).where(and(eq(returnsTable.id, parseInt(req.params.id)), eq(returnsTable.userId, req.user.id)));
  res.json({ success: true });
});

export default router;
