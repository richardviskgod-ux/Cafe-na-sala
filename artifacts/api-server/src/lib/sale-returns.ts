import { createHash } from "node:crypto";
import { db, salesTable, productsTable, clientsTable, returnsTable, cashFlowTable, stockMovementsTable, auditLogsTable, tracePartsTable } from "@workspace/db";
import { and, eq, sql } from "drizzle-orm";
import { FinancialError, insertSale, lockOwner } from "./financial-operations";

export type ReturnInput = {
  requestId: string; saleId: number; quantity: number; reason: string;
  replacementProductId?: number; replacementQuantity?: number;
};

// A return is a posted operation, not a mutable status on a legacy request.
export async function returnSale(userId: string, body: ReturnInput) {
  if (!body.requestId || !Number.isSafeInteger(body.saleId) ||
      !Number.isSafeInteger(body.quantity) || body.quantity < 1 || !body.reason?.trim()) {
    throw new FinancialError(400, "Informe venda, quantidade e motivo");
  }
  const hash = createHash("sha256").update(JSON.stringify(body)).digest("hex");
  return db.transaction(async tx => {
    await lockOwner(tx, userId);
    const [existing] = await tx.select().from(returnsTable).where(and(eq(returnsTable.userId, userId), eq(returnsTable.requestId, body.requestId)));
    if (existing) {
      if (existing.requestHash !== hash) throw new FinancialError(409, "Identificação já usada em outra devolução");
      return { operation: existing, replayed: true };
    }
    const [sale] = await tx.select().from(salesTable).where(and(eq(salesTable.id, body.saleId), eq(salesTable.userId, userId))).for("update");
    if (!sale || sale.cancelledAt) throw new FinancialError(404, "Venda ativa não encontrada");
    if (!sale.cashEntryId || !sale.productId) throw new FinancialError(409, "Venda antiga sem vínculos seguros; concilie antes de devolver");
    const [cash] = await tx.select().from(cashFlowTable).where(and(eq(cashFlowTable.id, sale.cashEntryId), eq(cashFlowTable.userId, userId)));
    if (!cash?.operationKey || cash.type !== "income" || Number(cash.amount) !== Number(sale.totalValue)) {
      throw new FinancialError(409, "Caixa original inconsistente; conciliação necessária");
    }
    const previous = await tx.select().from(returnsTable).where(and(
      eq(returnsTable.userId, userId), eq(returnsTable.saleId, sale.id),
    ));
    if (previous.some(r => !r.requestId && r.status !== "rejected")) {
      throw new FinancialError(409, "Há solicitação legada para esta venda. Revise-a antes de movimentar estoque ou caixa.");
    }
    const completed = previous.filter(r => r.status === "completed");
    const returned = completed.reduce((s, r) => s + r.quantity, 0);
    if (returned + body.quantity > sale.quantity) throw new FinancialError(409, "Quantidade supera o saldo disponível para devolução");
    const totalCents = Math.round(Number(sale.totalValue) * 100);
    const refundedCents = completed.reduce((s, r) => s + Math.round(Number(r.amount) * 100), 0);
    const amountCents = returned + body.quantity === sale.quantity
      ? totalCents - refundedCents : Math.floor(totalCents * body.quantity / sale.quantity);
    const [product] = await tx.select().from(productsTable).where(and(eq(productsTable.id, sale.productId), eq(productsTable.userId, userId))).for("update");
    if (!product) throw new FinancialError(409, "Produto original removido; concilie o estoque");
    const [traced] = await tx.select({ id: tracePartsTable.id }).from(tracePartsTable).where(and(eq(tracePartsTable.productId, product.id), eq(tracePartsTable.userId, userId)));
    if (traced) throw new FinancialError(409, "Devolva a unidade pelo módulo Rastreabilidade");
    await tx.update(productsTable).set({ stock: sql`${productsTable.stock} + ${body.quantity}` }).where(eq(productsTable.id, product.id));
    const [operation] = await tx.insert(returnsTable).values({
      userId, saleId: sale.id, requestId: body.requestId, requestHash: hash,
      clientName: sale.clientName, productName: sale.productName, quantity: body.quantity,
      amount: (amountCents / 100).toFixed(2), reason: body.reason.trim(),
      resolution: body.replacementProductId ? "Troca efetivada" : "Reembolso registrado",
      status: "completed",
    }).returning();
    const [refund] = await tx.insert(cashFlowTable).values({
      userId, type: "expense", amount: operation.amount, paymentMethod: cash.paymentMethod,
      category: "Devoluções", source: sale.source, operationKey: `return:${operation.id}`,
      description: `Devolução #${operation.id} da venda #${sale.id} — registro manual; confirmar reembolso no meio original`,
    }).returning();
    await tx.insert(stockMovementsTable).values({
      userId, productId: product.id, productName: product.name, type: "return",
      quantity: body.quantity, previousStock: product.stock, newStock: product.stock + body.quantity,
      note: `Devolução #${operation.id}; venda #${sale.id}`,
    });
    if (sale.clientId) {
      const [client] = await tx.update(clientsTable).set({
        totalPurchases: sql`${clientsTable.totalPurchases} - ${operation.amount}::numeric`,
        totalPaid: sale.source === "PDV" ? sql`${clientsTable.totalPaid} - ${operation.amount}::numeric` : clientsTable.totalPaid,
        balance: sale.source === "PDV" ? clientsTable.balance : sql`${clientsTable.balance} - ${operation.amount}::numeric`,
      }).where(and(eq(clientsTable.id, sale.clientId), eq(clientsTable.userId, userId))).returning();
      if (!client) throw new FinancialError(409, "Cliente removido; concilie o saldo");
    }
    let replacementSaleId: number | null = null;
    if (body.replacementProductId) {
      if (!Number.isSafeInteger(body.replacementQuantity) || body.replacementQuantity! < 1) throw new FinancialError(400, "Quantidade da troca inválida");
      const [replacement] = await tx.select().from(productsTable).where(and(eq(productsTable.id, body.replacementProductId), eq(productsTable.userId, userId))).for("update");
      if (!replacement) throw new FinancialError(404, "Produto de substituição não encontrado");
      const result = await insertSale(tx, userId, {
        clientName: sale.clientName, clientId: sale.clientId ?? undefined,
        productName: String(replacement.id), paymentMethod: cash.paymentMethod,
        quantity: body.replacementQuantity!, installments: 1,
        totalValue: Math.round(Number(replacement.price) * 100) * body.replacementQuantity! / 100,
        source: sale.source === "PDV" ? "PDV" : "Troca", requestId: `return:${operation.id}:replacement`,
        notes: `Troca da venda #${sale.id}; devolução #${operation.id}`,
      }, replacement.id);
      replacementSaleId = result.sale.id;
    }
    const [linked] = await tx.update(returnsTable).set({ cashEntryId: refund.id, replacementSaleId }).where(eq(returnsTable.id, operation.id)).returning();
    await tx.insert(auditLogsTable).values({
      userId, action: "RETURN", entity: "sale", entityId: String(sale.id),
      description: `Devolução #${operation.id} efetivada`, details: { returnId: operation.id, quantity: body.quantity, amount: operation.amount, replacementSaleId },
    });
    return { operation: linked, replayed: false };
  });
}
