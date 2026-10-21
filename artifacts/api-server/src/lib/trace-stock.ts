import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod/v4";
import {
  productsTable, tracePartsTable, traceLotsTable, traceUnitsTable,
  traceInvoicesTable, traceEventsTable, stockMovementsTable,
} from "@workspace/db";
import { type TraceTx, type TraceContext, TraceError, permit, idValue, optionalDay, traceEvent } from "./trace-context";

export const businessDay = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
export async function partFor(tx: TraceTx, ctx: TraceContext, partId: number) {
  const [part] = await tx.select().from(tracePartsTable).where(and(eq(tracePartsTable.id, partId), eq(tracePartsTable.userId, ctx.ownerId)));
  if (!part) throw new TraceError(404, "Peça não encontrada nesta empresa.");
  return part;
}
export async function stockDelta(tx: TraceTx, ctx: TraceContext, partId: number, delta: number, note: string) {
  const part = await partFor(tx, ctx, partId);
  const [product] = await tx.select().from(productsTable).where(and(eq(productsTable.id, part.productId), eq(productsTable.userId, ctx.ownerId))).for("update");
  if (!product || product.stock + delta < 0) throw new TraceError(409, "Saldo físico inconsistente. Reconcilie o estoque antes desta operação.");
  await tx.update(productsTable).set({ stock: product.stock + delta }).where(eq(productsTable.id, product.id));
  await tx.insert(stockMovementsTable).values({
    userId: ctx.ownerId, productId: product.id, productName: product.name,
    type: delta > 0 ? "in" : "out", quantity: Math.abs(delta),
    previousStock: product.stock, newStock: product.stock + delta, costPrice: product.costPrice,
    note: `Rastreabilidade: ${note}`,
  });
}
export async function receiveUnits(tx: TraceTx, ctx: TraceContext, payload: unknown) {
  permit(ctx, "operate");
  const b = z.object({
    partId: idValue, source: z.enum(["purchase", "existing_stock"]),
    quantity: z.number().int().min(1).max(500),
    lotCode: z.string().trim().toUpperCase().max(100).optional(),
    expiresAt: optionalDay, invoiceId: idValue.optional(),
    manufacturerSerials: z.array(z.string().trim().toUpperCase().min(1).max(150)).max(500).optional(),
    location: z.string().trim().min(1, "Informe a localização.").max(300),
  }).parse(payload);
  const part = await partFor(tx, ctx, b.partId);
  if (part.trackingMode === "lot" && !b.lotCode) throw new TraceError(400, "Informe o lote para este modo de controle.");
  if (b.manufacturerSerials?.length && b.manufacturerSerials.length !== b.quantity) throw new TraceError(400, "Informe uma série de fabricante por unidade ou deixe a lista vazia para usar só os identificadores internos.");
  if (b.manufacturerSerials && new Set(b.manufacturerSerials).size !== b.manufacturerSerials.length) throw new TraceError(409, "Há números de série duplicados nesta entrada.");
  let invoice: typeof traceInvoicesTable.$inferSelect | undefined;
  if (b.invoiceId) {
    [invoice] = await tx.select().from(traceInvoicesTable).where(and(eq(traceInvoicesTable.id, b.invoiceId), eq(traceInvoicesTable.userId, ctx.ownerId)));
    if (!invoice) throw new TraceError(404, "Documento fiscal não encontrado nesta empresa.");
  }
  if (b.source === "purchase" && !invoice) throw new TraceError(400, "Vincule o documento fiscal desta entrada.");
  if (b.source === "existing_stock") {
    const [product] = await tx.select().from(productsTable).where(eq(productsTable.id, part.productId)).for("update");
    const [count] = await tx.select({ value: sql<number>`count(*)::int` }).from(traceUnitsTable).where(and(
      eq(traceUnitsTable.userId, ctx.ownerId), eq(traceUnitsTable.partId, part.id), eq(traceUnitsTable.status, "in_stock"),
    ));
    if (!product || product.stock - Number(count.value) < b.quantity) throw new TraceError(409, "Quantidade maior que o estoque existente ainda não identificado.");
  }
  const code = b.lotCode || `ENTRADA-${randomUUID().slice(0, 12).toUpperCase()}`;
  let [lot] = await tx.select().from(traceLotsTable).where(and(
    eq(traceLotsTable.userId, ctx.ownerId), eq(traceLotsTable.partId, part.id), eq(traceLotsTable.code, code),
  ));
  if (lot) {
    if (lot.blocked) throw new TraceError(409, "Lote bloqueado: novas entradas não são permitidas.");
    if (lot.expiresAt !== b.expiresAt) throw new TraceError(409, "O lote já possui outra validade. Confira o cadastro, sem alterar o histórico.");
  } else {
    [lot] = await tx.insert(traceLotsTable).values({ userId: ctx.ownerId, partId: part.id, code, expiresAt: b.expiresAt }).returning();
  }
  const units = await tx.insert(traceUnitsTable).values(Array.from({ length: b.quantity }, (_, i) => ({
    userId: ctx.ownerId, partId: part.id, lotId: lot.id,
    internalSerial: `YUKI-${randomUUID().toUpperCase()}`,
    manufacturerSerial: b.manufacturerSerials?.[i] || null,
    supplierId: invoice?.supplierId ?? null, invoiceId: invoice?.id ?? null, location: b.location,
  }))).returning();
  if (b.source === "purchase") await stockDelta(tx, ctx, part.id, b.quantity, `Entrada do lote ${lot.code}`);
  await tx.insert(traceEventsTable).values(units.map(unit => ({
    userId: ctx.ownerId, actorId: ctx.actorId, actorName: ctx.actorName,
    unitId: unit.id, partId: part.id, lotId: lot.id,
    type: b.source === "purchase" ? "receive" : "identify",
    reason: b.source === "purchase" ? "Entrada de nova peça no estoque" : "Identificação do estoque existente, sem somar saldo",
    details: { source: b.source, internalSerial: unit.internalSerial, manufacturerSerial: unit.manufacturerSerial, invoiceId: unit.invoiceId, location: b.location },
  })));
  await traceEvent(tx, ctx, {
    type: "receipt", partId: part.id, lotId: lot.id, reason: `${b.quantity} unidade(s) identificada(s)`,
    details: { ...b, unitIds: units.map(u => u.id) },
  });
  return units[0].id;
}
