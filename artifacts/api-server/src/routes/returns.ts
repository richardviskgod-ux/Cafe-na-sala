import { requireAuth } from "../middlewares/requireAuth";
import { Router, type IRouter } from "express";
import { db, returnsTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";
import { z } from "zod/v4";
import { financialHandler } from "../lib/financial-http";
import { returnSale } from "../lib/sale-returns";

const router: IRouter = Router();
const operationSchema = z.object({
  requestId: z.string().uuid(), saleId: z.number().int().positive(), quantity: z.number().int().positive(),
  reason: z.string().trim().min(1).max(500),
  replacementProductId: z.number().int().positive().optional(), replacementQuantity: z.number().int().positive().optional(),
});
router.post("/returns/execute", requireAuth, financialHandler(async (req, res) => {
  const parsed = operationSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Dados inválidos", details: parsed.error.message }); return; }
  const result = await returnSale(req.dbUser.id, parsed.data);
  res.status(result.replayed ? 200 : 201).json({ ...result, operation: fmt(result.operation) });
}));

function fmt(r: typeof returnsTable.$inferSelect) {
  return {
    id: r.id, saleId: r.saleId, clientName: r.clientName, productName: r.productName,
    quantity: r.quantity, amount: parseFloat(r.amount as string),
    reason: r.reason, resolution: r.resolution, status: r.status,
    notes: r.notes, createdAt: r.createdAt.toISOString(),
    cashEntryId: r.cashEntryId, replacementSaleId: r.replacementSaleId,
  };
}

router.get("/returns", requireAuth, async (req, res) => {
  const rows = await db.select().from(returnsTable).where(eq(returnsTable.userId, req.dbUser.id)).orderBy(desc(returnsTable.createdAt));
  res.json(rows.map(fmt));
});

router.post("/returns", requireAuth, async (req, res) => {
  const { saleId, clientName, productName, quantity, amount, reason, resolution, status, notes } = req.body;
  if (!clientName || !productName || !reason || !resolution) { res.status(400).json({ error: "Campos obrigatórios faltando" }); return; }
  const [row] = await db.insert(returnsTable).values({
    userId: req.dbUser.id, saleId: saleId || null, clientName, productName,
    quantity: quantity || 1, amount: (amount || 0).toString(),
    reason, resolution, status: status || "pending", notes: notes || null,
  }).returning();
  res.status(201).json(fmt(row));
});

router.patch("/returns/:id", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const [existing] = await db.select().from(returnsTable).where(and(eq(returnsTable.id, id), eq(returnsTable.userId, req.dbUser.id)));
  if (existing?.requestId) { res.status(409).json({ error: "Devolução efetivada não pode ser alterada" }); return; }
  const updates: any = {};
  ["saleId", "clientName", "productName", "quantity", "amount", "reason", "resolution", "status", "notes"].forEach(f => {
    if (req.body[f] !== undefined) updates[f] = f === "amount" ? req.body[f].toString() : req.body[f];
  });
  const [row] = await db.update(returnsTable).set(updates).where(and(eq(returnsTable.id, id), eq(returnsTable.userId, req.dbUser.id))).returning();
  if (!row) { res.status(404).json({ error: "Devolução não encontrada" }); return; }
  res.json(fmt(row));
});

router.delete("/returns/:id", requireAuth, async (req, res) => {
  const [existing] = await db.select().from(returnsTable).where(and(eq(returnsTable.id, Number(req.params.id)), eq(returnsTable.userId, req.dbUser.id)));
  if (existing?.requestId) { res.status(409).json({ error: "Devolução efetivada deve permanecer para auditoria" }); return; }
  await db.delete(returnsTable).where(and(eq(returnsTable.id, parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id)), eq(returnsTable.userId, req.dbUser.id)));
  res.json({ success: true });
});

export default router;
