import { requireAuth } from "../middlewares/requireAuth";
import { Router, type IRouter } from "express";
import { db, purchaseOrdersTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";

const router: IRouter = Router();

function fmt(p: typeof purchaseOrdersTable.$inferSelect) {
  return {
    id: p.id,
    orderNumber: p.orderNumber,
    supplierId: p.supplierId,
    supplierName: p.supplierName,
    status: p.status,
    totalAmount: parseFloat(p.totalAmount),
    items: JSON.parse(p.items || "[]"),
    notes: p.notes,
    expectedDate: p.expectedDate,
    receivedDate: p.receivedDate,
    createdAt: p.createdAt.toISOString(),
  };
}

router.get("/purchase-orders", requireAuth, async (req, res) => {
  const rows = await db.select().from(purchaseOrdersTable)
    .where(eq(purchaseOrdersTable.userId, req.dbUser.id))
    .orderBy(desc(purchaseOrdersTable.createdAt));
  res.json(rows.map(fmt));
});

router.post("/purchase-orders", requireAuth, async (req, res) => {
  const { supplierName, supplierId, items, totalAmount, notes, expectedDate } = req.body;
  const orderNumber = `PO-${Date.now().toString().slice(-6)}`;
  const [row] = await db.insert(purchaseOrdersTable).values({
    userId: req.dbUser.id, orderNumber, supplierId: supplierId || null, supplierName: supplierName || null,
    items: JSON.stringify(items || []), totalAmount: String(parseFloat(totalAmount ?? "0")),
    notes: notes || null, expectedDate: expectedDate || null,
  }).returning();
  res.status(201).json(fmt(row));
});

router.patch("/purchase-orders/:id", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const { status, items, totalAmount, notes, expectedDate, receivedDate } = req.body;
  const [row] = await db.update(purchaseOrdersTable).set({
    status, items: items ? JSON.stringify(items) : undefined,
    totalAmount: totalAmount ? String(parseFloat(totalAmount)) : undefined,
    notes, expectedDate, receivedDate, updatedAt: new Date(),
  }).where(and(eq(purchaseOrdersTable.id, id), eq(purchaseOrdersTable.userId, req.dbUser.id))).returning();
  if (!row) { res.status(404).json({ error: "Pedido não encontrado" }); return; }
  res.json(fmt(row));
});

router.delete("/purchase-orders/:id", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  await db.delete(purchaseOrdersTable).where(and(eq(purchaseOrdersTable.id, id), eq(purchaseOrdersTable.userId, req.dbUser.id)));
  res.json({ success: true });
});

export default router;
