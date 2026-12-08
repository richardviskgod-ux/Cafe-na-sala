import { requireAuth } from "../middlewares/requireAuth";
import { Router, type IRouter } from "express";
import { db, salesTable } from "@workspace/db";
import { and, eq, isNull } from "drizzle-orm";
import { CreateSaleBody } from "@workspace/api-zod";
import { cancelSale, recordSale } from "../lib/financial-operations";
import { financialHandler, financialId } from "../lib/financial-http";
import { checkout } from "../lib/checkout";
import { z } from "zod/v4";

const router: IRouter = Router();
const checkoutSchema = z.object({
  requestId: z.string().uuid(),
  items: z.array(z.object({
    productId: z.number().int().positive(),
    quantity: z.number().int().positive(),
    customTotal: z.number().positive().optional(),
    scaleBarcode: z.string().regex(/^2\d{12}$/).optional(),
    scaleWeightKg: z.number().positive().optional(),
  })).min(1).max(100),
  clientId: z.number().int().positive().optional(), clientName: z.string().max(255).optional(),
  paymentMethod: z.enum(["dinheiro", "pix", "credito", "debito"]),
  discount: z.number().nonnegative(), expectedTotal: z.number().nonnegative(),
});

router.post("/sales/checkout", requireAuth, financialHandler(async (req, res) => {
  const parsed = checkoutSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Carrinho inválido", details: parsed.error.message }); return; }
  const result = await checkout(req.dbUser.id, parsed.data);
  res.status(result.replayed ? 200 : 201).json({ ...result, sales: result.sales.map(formatSale) });
}));

function formatSale(s: typeof salesTable.$inferSelect) {
  return {
    id: s.id, clientName: s.clientName, productName: s.productName,
    paymentMethod: s.paymentMethod, quantity: s.quantity, installments: s.installments,
    totalValue: Number(s.totalValue), installmentValue: Number(s.installmentValue),
    notes: s.notes ?? null, source: s.source ?? null,
    date: s.date.toLocaleString("pt-BR", {
      day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
    }),
    rawDate: s.date.toISOString(),
  };
}

router.get("/sales", requireAuth, async (req, res) => {
  const sales = await db.select().from(salesTable)
    .where(and(eq(salesTable.userId, req.dbUser.id), isNull(salesTable.cancelledAt)))
    .orderBy(salesTable.id);
  res.json(sales.map(formatSale));
});

router.post("/sales", requireAuth, financialHandler(async (req, res) => {
  const parsed = CreateSaleBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Dados inválidos", details: parsed.error.message }); return;
  }
  const { sale, replayed } = await recordSale(req.dbUser.id, parsed.data);
  res.status(replayed ? 200 : 201).json(formatSale(sale));
}));

router.delete("/sales/:id", requireAuth, financialHandler(async (req, res) => {
  await cancelSale(req.dbUser.id, financialId(req.params.id));
  res.json({ success: true });
}));

export default router;
