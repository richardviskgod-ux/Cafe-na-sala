import { createHash } from "node:crypto";
import { db, salesTable, productsTable, clientsTable } from "@workspace/db";
import { and, eq } from "drizzle-orm";
import { FinancialError, insertSale, lockOwner } from "./financial-operations";
import { isValidScaleBarcode } from "./scale-barcode";

export type CheckoutItemInput = {
  productId: number;
  quantity: number;
  customTotal?: number;
  scaleBarcode?: string;
  scaleWeightKg?: number;
};

export type CheckoutInput = {
  requestId: string; items: CheckoutItemInput[];
  clientId?: number; clientName?: string; paymentMethod: string;
  discount: number; expectedTotal: number;
};
const METHODS = ["dinheiro", "pix", "credito", "debito"];

export async function checkout(userId: string, body: CheckoutInput) {
  const regularIds = body.items.filter(i => !i.scaleBarcode).map(i => i.productId);
  if (!body.requestId || body.requestId.length > 100 || !METHODS.includes(body.paymentMethod) ||
      !Array.isArray(body.items) || !body.items.length || body.items.length > 100 ||
      !Number.isFinite(body.discount) || body.discount < 0 || !Number.isFinite(body.expectedTotal) ||
      body.items.some(i =>
        !Number.isSafeInteger(i.productId) || !Number.isSafeInteger(i.quantity) || i.quantity < 1 ||
        (i.customTotal !== undefined && (!Number.isFinite(i.customTotal) || i.customTotal <= 0 || !i.scaleBarcode || !isValidScaleBarcode(i.scaleBarcode))) ||
        (i.scaleBarcode !== undefined && !isValidScaleBarcode(i.scaleBarcode))
      ) ||
      new Set(regularIds).size !== regularIds.length) {
    throw new FinancialError(400, "Carrinho, etiqueta de balança, pagamento ou desconto inválido");
  }
  const hash = createHash("sha256").update(JSON.stringify(body)).digest("hex");
  return db.transaction(async tx => {
    await lockOwner(tx, userId);
    const [first] = await tx.select().from(salesTable).where(and(
      eq(salesTable.userId, userId), eq(salesTable.requestId, `pdv:${body.requestId}:0`),
    ));
    if (first) {
      if (!first.notes?.startsWith(`checkout:${hash}`)) throw new FinancialError(409, "Este carrinho já foi registrado com outros dados");
      const sales = [];
      for (let i = 0; i < body.items.length; i++) {
        const [sale] = await tx.select().from(salesTable).where(and(
          eq(salesTable.userId, userId), eq(salesTable.requestId, `pdv:${body.requestId}:${i}`),
        ));
        if (!sale || sale.cancelledAt) throw new FinancialError(409, "Venda já cancelada ou inconsistente");
        sales.push(sale);
      }
      return { sales, total: sales.reduce((s, x) => s + Math.round(Number(x.totalValue) * 100), 0) / 100, replayed: true };
    }
    let clientName = body.clientName?.trim() || "Avulso";
    if (body.clientId) {
      const [client] = await tx.select().from(clientsTable).where(and(eq(clientsTable.id, body.clientId), eq(clientsTable.userId, userId)));
      if (!client) throw new FinancialError(404, "Cliente não encontrado");
      clientName = client.name;
    }
    const lines = [];
    for (const item of body.items) {
      const [product] = await tx.select().from(productsTable).where(and(eq(productsTable.id, item.productId), eq(productsTable.userId, userId))).for("update");
      if (!product) throw new FinancialError(404, "Produto não encontrado");
      const cents = item.customTotal !== undefined
        ? Math.round(item.customTotal * 100)
        : Math.round(Number(product.price) * 100) * item.quantity;
      lines.push({ ...item, product, cents });
    }
    const subtotal = lines.reduce((s, i) => s + i.cents, 0);
    const discount = Math.round(body.discount * 100);
    const total = subtotal - discount;
    if (total < 0 || Math.round(body.expectedTotal * 100) !== total) {
      throw new FinancialError(409, "Total ou preço mudou. Atualize o carrinho antes de cobrar.");
    }
    const sales = [];
    let allocated = 0;
    for (let index = 0; index < lines.length; index++) {
      const line = lines[index];
      const cents = index === lines.length - 1 ? total - allocated : (subtotal ? Math.floor(line.cents * total / subtotal) : 0);
      allocated += cents;
      const scaleSuffix = line.scaleBarcode
        ? ` | balanca:${line.scaleBarcode}${line.scaleWeightKg ? ` (${line.scaleWeightKg.toFixed(3)}kg)` : ""}`
        : "";
      const result = await insertSale(tx, userId, {
        clientName, clientId: body.clientId, productName: String(line.productId),
        quantity: line.quantity, paymentMethod: body.paymentMethod, installments: 1,
        totalValue: cents / 100, source: "PDV", notes: `checkout:${hash}${scaleSuffix}`,
        requestId: `pdv:${body.requestId}:${index}`,
      }, line.productId);
      sales.push(result.sale);
    }
    return { sales, total: total / 100, replayed: false };
  });
}
