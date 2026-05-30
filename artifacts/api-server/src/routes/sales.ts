import { Router, type IRouter } from "express";
import { addPointsToUser } from "./profile";
import { db, salesTable, productsTable, clientsTable, cashFlowTable } from "@workspace/db";
import { and, eq } from "drizzle-orm";
import { CreateSaleBody, DeleteProductParams } from "@workspace/api-zod";
import { logAudit } from "../lib/audit";

const router: IRouter = Router();

function formatDate(d: Date) {
  return d.toLocaleString("pt-BR", {
    day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

router.get("/sales", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const sales = await db
    .select()
    .from(salesTable)
    .where(eq(salesTable.userId, req.user.id))
    .orderBy(salesTable.id);
  res.json(sales.map((s) => ({
    id: s.id,
    clientName: s.clientName,
    productName: s.productName,
    paymentMethod: s.paymentMethod,
    quantity: s.quantity,
    installments: s.installments,
    totalValue: parseFloat(s.totalValue),
    installmentValue: parseFloat(s.installmentValue),
    notes: s.notes ?? null,
    source: s.source ?? null,
    date: formatDate(s.date),
    rawDate: s.date.toISOString(),
  })));
});

router.post("/sales", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  let body: ReturnType<typeof CreateSaleBody.parse>;
  try { body = CreateSaleBody.parse(req.body); }
  catch (e: any) { res.status(400).json({ error: "Dados inválidos", details: e.errors ?? e.message }); return; }
  const installments = Math.max(1, body.installments);
  const uid = req.user.id;

  const [product] = await db
    .select()
    .from(productsTable)
    .where(and(eq(productsTable.name, body.productName), eq(productsTable.userId, uid)));

  if (product) {
    if (product.stock < body.quantity) { res.status(400).json({ error: "Estoque insuficiente" }); return; }
    await db
      .update(productsTable)
      .set({ stock: product.stock - body.quantity })
      .where(and(eq(productsTable.name, body.productName), eq(productsTable.userId, uid)));
  }

  const pricePerUnit = product ? parseFloat(product.price) : (body.unitPrice ?? 0);
  const totalValue = body.totalValue ?? (pricePerUnit * body.quantity);
  const installmentValue = totalValue / installments;

  if (body.clientName !== "Avulso" && body.clientName.trim() !== "") {
    const [client] = await db
      .select()
      .from(clientsTable)
      .where(and(eq(clientsTable.name, body.clientName), eq(clientsTable.userId, uid)));
    if (client) {
      const newTotal = parseFloat(client.totalPurchases) + totalValue;
      const newBalance = newTotal - parseFloat(client.totalPaid);
      await db
        .update(clientsTable)
        .set({ totalPurchases: String(newTotal), balance: String(newBalance) })
        .where(and(eq(clientsTable.id, client.id), eq(clientsTable.userId, uid)));
    }
  }

  const [sale] = await db
    .insert(salesTable)
    .values({
      userId: uid,
      clientName: body.clientName,
      productName: body.productName,
      paymentMethod: body.paymentMethod,
      quantity: body.quantity,
      installments,
      totalValue: String(totalValue),
      installmentValue: String(installmentValue),
      notes: body.notes || null,
      source: body.source || null,
    })
    .returning();

  // Auto-lançamento no Fluxo de Caixa
  const cashDesc = body.notes
    ? `Venda: ${body.productName}${body.quantity > 1 ? ` (${body.quantity}x)` : ""} — ${body.clientName} | ${body.notes}`
    : `Venda: ${body.productName}${body.quantity > 1 ? ` (${body.quantity}x)` : ""} — ${body.clientName}`;

  await db.insert(cashFlowTable).values({
    userId: uid,
    type: "income",
    amount: String(totalValue),
    description: cashDesc,
    paymentMethod: body.paymentMethod,
    category: "Vendas",
    source: body.source || null,
  });

  await addPointsToUser(uid, 10);
  await logAudit({ userId: uid, action: "SALE", entity: "sale", entityId: sale.id, description: `Venda de "${body.productName}" para ${body.clientName} — R$ ${totalValue.toFixed(2)}`, details: { quantity: body.quantity, paymentMethod: body.paymentMethod, totalValue } });

  res.status(201).json({
    id: sale.id,
    clientName: sale.clientName,
    productName: sale.productName,
    paymentMethod: sale.paymentMethod,
    quantity: sale.quantity,
    installments: sale.installments,
    totalValue: parseFloat(sale.totalValue),
    installmentValue: parseFloat(sale.installmentValue),
    date: formatDate(sale.date),
  });
});

router.delete("/sales/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { id } = DeleteProductParams.parse({ id: parseInt(req.params.id) });
  await db.delete(salesTable).where(and(eq(salesTable.id, id), eq(salesTable.userId, req.user.id)));
  await logAudit({ userId: req.user.id, action: "DELETE", entity: "sale", entityId: id, description: `Venda #${id} cancelada/removida` });
  res.json({ success: true });
});

export default router;
