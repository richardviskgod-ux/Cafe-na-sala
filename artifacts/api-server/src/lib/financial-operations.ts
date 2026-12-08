import { createHash, randomUUID } from "node:crypto";
import {
  db, salesTable, productsTable, clientsTable, cashFlowTable,
  billsTable, auditLogsTable, profileTable, tracePartsTable, stockMovementsTable, returnsTable,
  yukiCoinSettingsTable, yukiCoinWalletsTable, yukiCoinTransactionsTable,
} from "@workspace/db";
import { and, eq, gte, sql } from "drizzle-orm";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type SaleInput = {
  clientName: string; productName: string; paymentMethod: string;
  quantity: number; installments: number; unitPrice?: number; totalValue?: number;
  notes?: string | null; source?: string | null; requestId?: string; clientId?: number;
};

export class FinancialError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

// Serialize financial transitions for an owner, including retries arriving at
// different server processes. Row updates below also protect shared resources.
export async function lockOwner(tx: Tx, userId: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${userId}, 14821))`);
}

function money(value: number) {
  if (!Number.isFinite(value) || value < 0 || value > 99999999.99) {
    throw new FinancialError(400, "Valor inválido");
  }
  return value.toFixed(2);
}

export async function insertSale(tx: Tx, userId: string, body: SaleInput, productId?: number) {
  const requestHash = createHash("sha256").update(JSON.stringify({
    clientName: body.clientName, productName: body.productName, paymentMethod: body.paymentMethod,
    quantity: body.quantity, installments: body.installments,
    unitPrice: body.unitPrice ?? null, totalValue: body.totalValue ?? null,
     notes: body.notes || null, source: body.source || null, productId: productId ?? null, clientId: body.clientId ?? null,
  })).digest("hex");
  if (body.requestId) {
    const [existing] = await tx.select().from(salesTable).where(and(
      eq(salesTable.userId, userId), eq(salesTable.requestId, body.requestId),
    ));
    if (existing) {
      if (existing.requestHash !== requestHash) {
        throw new FinancialError(409, "Esta identificação já foi usada em outra venda");
      }
      if (existing.cancelledAt) throw new FinancialError(409, "Esta venda já foi cancelada");
      return { sale: existing, replayed: true };
    }
  }
  if (!Number.isSafeInteger(body.quantity) || body.quantity < 1 ||
      !Number.isSafeInteger(body.installments) || body.installments < 1) {
    throw new FinancialError(400, "Quantidade e parcelas devem ser inteiros positivos");
  }
  const products = await tx.select().from(productsTable).where(and(
    eq(productsTable.userId, userId),
    productId ? eq(productsTable.id, productId) : eq(productsTable.name, body.productName),
  )).for("update");
  if (products.length > 1) throw new FinancialError(409, "Há produtos com o mesmo nome; diferencie os nomes antes de vender");
  const product = products[0];
  if (product) {
    const [traced] = await tx.select({ id: tracePartsTable.id }).from(tracePartsTable).where(and(eq(tracePartsTable.productId, product.id), eq(tracePartsTable.userId, userId)));
    if (traced) throw new FinancialError(409, "Peça rastreável: use a Rastreabilidade para identificar a unidade e vinculá-la à ordem de serviço. A baixa genérica do PDV não é permitida.");
  }
  if (productId && !product) throw new FinancialError(404, "Produto não encontrado");
  if (!product && body.totalValue === undefined && body.unitPrice === undefined) {
    throw new FinancialError(400, "Informe o valor para um produto não cadastrado");
  }
  const totalValue = money(body.totalValue ?? Number(product?.price ?? body.unitPrice) * body.quantity);
  if (product) {
    const [updated] = await tx.update(productsTable)
      .set({ stock: sql`${productsTable.stock} - ${body.quantity}` })
      .where(and(eq(productsTable.id, product.id), eq(productsTable.userId, userId),
        gte(productsTable.stock, body.quantity))).returning();
    if (!updated) throw new FinancialError(400, "Estoque insuficiente");
  }
  let clientId: number | null = null;
  if (body.clientName !== "Avulso" && body.clientName.trim() !== "") {
    const clients = await tx.select().from(clientsTable).where(and(
      body.clientId ? eq(clientsTable.id, body.clientId) : eq(clientsTable.name, body.clientName), eq(clientsTable.userId, userId),
    )).for("update");
    if (clients.length > 1) throw new FinancialError(409, "Há clientes com o mesmo nome; diferencie os nomes antes de vender");
    if (clients[0]) {
      clientId = clients[0].id;
      await tx.update(clientsTable).set({
        totalPurchases: sql`${clientsTable.totalPurchases} + ${totalValue}::numeric`,
        totalPaid: body.source === "PDV" ? sql`${clientsTable.totalPaid} + ${totalValue}::numeric` : clientsTable.totalPaid,
        balance: body.source === "PDV" ? clientsTable.balance : sql`${clientsTable.totalPurchases} + ${totalValue}::numeric - ${clientsTable.totalPaid}`,
      }).where(and(eq(clientsTable.id, clientId), eq(clientsTable.userId, userId)));
    }
  }
  const [sale] = await tx.insert(salesTable).values({
    userId, clientName: body.clientName, productName: product?.name ?? body.productName,
    paymentMethod: body.paymentMethod, quantity: body.quantity, installments: body.installments,
    totalValue, installmentValue: money(Number(totalValue) / body.installments),
    notes: body.notes || null, source: body.source || null,
    productId: product?.id ?? null, clientId,
    requestId: body.requestId ?? null, requestHash,
  }).returning();
  if (product) await tx.insert(stockMovementsTable).values({
    userId, productId: product.id, productName: product.name, type: "sale",
    quantity: body.quantity, previousStock: product.stock, newStock: product.stock - body.quantity,
    note: `Venda #${sale.id}`,
  });
  const [cash] = await tx.insert(cashFlowTable).values({
    userId, type: "income", amount: totalValue,
    description: `Venda: ${sale.productName}${body.quantity > 1 ? ` (${body.quantity}x)` : ""} — ${body.clientName}${body.notes ? ` | ${body.notes}` : ""}`,
    paymentMethod: body.paymentMethod, category: "Vendas", source: body.source || null,
    operationKey: `sale:${sale.id}`,
  }).returning();
  const [linked] = await tx.update(salesTable).set({ cashEntryId: cash.id })
    .where(eq(salesTable.id, sale.id)).returning();
  await tx.insert(profileTable).values({ userId, points: 10 }).onConflictDoUpdate({
    target: profileTable.userId,
    set: { points: sql`${profileTable.points} + 10`, updatedAt: new Date() },
  });
  // Automatic Yuki Coin cashback when a registered client buys
  if (clientId) {
    const [ycSettings] = await tx
      .select()
      .from(yukiCoinSettingsTable)
      .where(eq(yukiCoinSettingsTable.userId, userId))
      .limit(1);
    const enabled = ycSettings ? ycSettings.enabled : true;
    const coinsPerReal = ycSettings ? Number(ycSettings.coinsPerReal) : 1;
    const minSaleValue = ycSettings ? Number(ycSettings.minSaleValue) : 10;
    const saleAmount = Number(totalValue);
    if (enabled && coinsPerReal > 0 && saleAmount >= minSaleValue) {
      const earned = Math.floor(saleAmount * coinsPerReal);
      if (earned > 0) {
        const [wallet] = await tx
          .insert(yukiCoinWalletsTable)
          .values({
            userId,
            clientId,
            balance: earned,
            totalEarned: earned,
            totalSpent: 0,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: [yukiCoinWalletsTable.userId, yukiCoinWalletsTable.clientId],
            set: {
              balance: sql`${yukiCoinWalletsTable.balance} + ${earned}`,
              totalEarned: sql`${yukiCoinWalletsTable.totalEarned} + ${earned}`,
              updatedAt: new Date(),
            },
          })
          .returning();
        await tx.insert(yukiCoinTransactionsTable).values({
          userId,
          clientId,
          type: "cashback",
          amount: earned,
          balanceAfter: wallet.balance,
          description: `Cashback da venda #${sale.id} (${sale.productName})`,
          saleId: sale.id,
        });
      }
    }
  }
  await tx.insert(auditLogsTable).values({
    userId, action: "SALE", entity: "sale", entityId: String(sale.id),
    description: `Venda de "${sale.productName}" para ${body.clientName} — R$ ${totalValue}`,
    details: { quantity: body.quantity, paymentMethod: body.paymentMethod, totalValue: Number(totalValue) },
  });
  return { sale: linked, replayed: false };
}

export async function recordSale(userId: string, body: SaleInput) {
  return db.transaction(async (tx) => {
    await lockOwner(tx, userId);
    return insertSale(tx, userId, body);
  });
}

export async function quickSale(userId: string, productId: number, requestId?: string) {
  return db.transaction(async (tx) => {
    await lockOwner(tx, userId);
    const [product] = await tx.select().from(productsTable).where(and(
      eq(productsTable.id, productId), eq(productsTable.userId, userId),
    )).for("update");
    if (!product) throw new FinancialError(404, "Produto não encontrado");
    // Product name can change between retries: the stable ID is the identity.
    const result = await insertSale(tx, userId, {
      clientName: "Avulso", productName: String(productId), paymentMethod: "Dinheiro",
      quantity: 1, installments: 1, requestId,
    }, productId);
    const [updated] = await tx.select().from(productsTable).where(eq(productsTable.id, productId));
    return { ...result, product: updated };
  });
}

async function reverseCash(tx: Tx, userId: string, cashEntryId: number, key: string) {
  const [cash] = await tx.select().from(cashFlowTable).where(and(
    eq(cashFlowTable.id, cashEntryId), eq(cashFlowTable.userId, userId),
  )).for("update");
  if (!cash || !cash.operationKey) throw new FinancialError(409, "Lançamento original não encontrado; confira o caixa antes de estornar");
  await tx.insert(cashFlowTable).values({
    userId, type: cash.type === "income" ? "expense" : "income", amount: cash.amount,
    description: `Estorno: ${cash.description}`, paymentMethod: cash.paymentMethod,
    category: cash.category, source: cash.source, operationKey: key,
  });
}

export async function cancelSale(userId: string, id: number) {
  return db.transaction(async (tx) => {
    await lockOwner(tx, userId);
    const [sale] = await tx.select().from(salesTable).where(and(
      eq(salesTable.id, id), eq(salesTable.userId, userId),
    )).for("update");
    if (!sale) throw new FinancialError(404, "Venda não encontrada");
    if (sale.cancelledAt) return;
    // Do not infer historical links from editable/non-unique names or descriptions.
    if (!sale.cashEntryId) throw new FinancialError(409, "Venda antiga sem vínculo de caixa; concilie os dados antes de cancelar");
    const [returned] = await tx.select({ id: returnsTable.id }).from(returnsTable).where(and(
      eq(returnsTable.userId, userId), eq(returnsTable.saleId, id), eq(returnsTable.status, "completed"),
    ));
    if (returned) throw new FinancialError(409, "Venda com devolução efetivada; não é permitido estornar novamente");
    if (sale.productId) {
      const [product] = await tx.update(productsTable)
        .set({ stock: sql`${productsTable.stock} + ${sale.quantity}` })
        .where(and(eq(productsTable.id, sale.productId), eq(productsTable.userId, userId))).returning();
      if (!product) throw new FinancialError(409, "Produto original removido; concilie o estoque antes de cancelar");
      await tx.insert(stockMovementsTable).values({
        userId, productId: product.id, productName: product.name, type: "return",
        quantity: sale.quantity, previousStock: product.stock - sale.quantity, newStock: product.stock,
        note: `Cancelamento da venda #${sale.id}`,
      });
    }
    if (sale.clientId) {
      const [client] = await tx.update(clientsTable).set({
        totalPurchases: sql`${clientsTable.totalPurchases} - ${sale.totalValue}::numeric`,
        totalPaid: sale.source === "PDV" ? sql`${clientsTable.totalPaid} - ${sale.totalValue}::numeric` : clientsTable.totalPaid,
        balance: sale.source === "PDV" ? clientsTable.balance : sql`${clientsTable.totalPurchases} - ${sale.totalValue}::numeric - ${clientsTable.totalPaid}`,
      }).where(and(eq(clientsTable.id, sale.clientId), eq(clientsTable.userId, userId))).returning();
      if (!client) throw new FinancialError(409, "Cliente original removido; concilie o saldo antes de cancelar");
    }
    await reverseCash(tx, userId, sale.cashEntryId, `sale:${id}:reversal`);
    if (sale.clientId) {
      const cashbackTxs = await tx
        .select()
        .from(yukiCoinTransactionsTable)
        .where(and(
          eq(yukiCoinTransactionsTable.userId, userId),
          eq(yukiCoinTransactionsTable.saleId, id),
          eq(yukiCoinTransactionsTable.type, "cashback"),
        ));
      const earnedToReverse = cashbackTxs.reduce((s, t) => s + t.amount, 0);
      if (earnedToReverse > 0) {
        const [wallet] = await tx
          .update(yukiCoinWalletsTable)
          .set({
            balance: sql`GREATEST(0, ${yukiCoinWalletsTable.balance} - ${earnedToReverse})`,
            totalEarned: sql`GREATEST(0, ${yukiCoinWalletsTable.totalEarned} - ${earnedToReverse})`,
            updatedAt: new Date(),
          })
          .where(and(
            eq(yukiCoinWalletsTable.userId, userId),
            eq(yukiCoinWalletsTable.clientId, sale.clientId),
          ))
          .returning();
        if (wallet) {
          await tx.insert(yukiCoinTransactionsTable).values({
            userId,
            clientId: sale.clientId,
            type: "reversal",
            amount: -earnedToReverse,
            balanceAfter: wallet.balance,
            description: `Estorno de cashback da venda #${id}`,
            saleId: id,
          });
        }
      }
    }
    await tx.update(salesTable).set({ cancelledAt: new Date() }).where(eq(salesTable.id, id));
    await tx.update(profileTable).set({ points: sql`${profileTable.points} - 10`, updatedAt: new Date() })
      .where(eq(profileTable.userId, userId));
    await tx.insert(auditLogsTable).values({
      userId, action: "DELETE", entity: "sale", entityId: String(id),
      description: `Venda #${id} cancelada com estorno de estoque, saldo e caixa`,
    });
  });
}

export async function setBillPaid(userId: string, id: number, paid: boolean) {
  return db.transaction(async (tx) => {
    await lockOwner(tx, userId);
    const [bill] = await tx.select().from(billsTable).where(and(
      eq(billsTable.id, id), eq(billsTable.userId, userId),
    )).for("update");
    if (!bill) throw new FinancialError(404, "Conta não encontrada");
    if (Boolean(bill.paidAt) === paid) return bill;
    if (!paid) {
      if (!bill.cashEntryId) throw new FinancialError(409, "Pagamento antigo sem vínculo de caixa; concilie os dados antes de estornar");
      await reverseCash(tx, userId, bill.cashEntryId, `bill:${id}:reversal:${bill.cashEntryId}`);
      const [updated] = await tx.update(billsTable).set({ paidAt: null, cashEntryId: null })
        .where(eq(billsTable.id, id)).returning();
      return updated;
    }
    if (!["payable", "receivable"].includes(bill.type) || Number(bill.amount) <= 0) {
      throw new FinancialError(400, "Tipo ou valor da conta inválido");
    }
    money(Number(bill.amount));
    const [cash] = await tx.insert(cashFlowTable).values({
      userId, type: bill.type === "payable" ? "expense" : "income", amount: bill.amount,
      description: `${bill.type === "payable" ? "Pagamento" : "Recebimento"}: ${bill.description}${bill.clientName ? ` — ${bill.clientName}` : ""}`,
      paymentMethod: "Dinheiro", category: bill.category || "Contas",
      operationKey: `bill:${id}:payment:${randomUUID()}`,
    }).returning();
    const [updated] = await tx.update(billsTable).set({ paidAt: new Date(), cashEntryId: cash.id })
      .where(eq(billsTable.id, id)).returning();
    return updated;
  });
}

export async function deleteBill(userId: string, id: number) {
  return db.transaction(async (tx) => {
    await lockOwner(tx, userId);
    const [bill] = await tx.select().from(billsTable).where(and(
      eq(billsTable.id, id), eq(billsTable.userId, userId),
    )).for("update");
    if (!bill) throw new FinancialError(404, "Conta não encontrada");
    if (bill.paidAt) throw new FinancialError(409, "Desfaça o pagamento antes de excluir esta conta");
    await tx.delete(billsTable).where(eq(billsTable.id, id));
  });
}
