import { and, eq } from "drizzle-orm";
import { z } from "zod/v4";
import {
  traceUnitsTable, traceLotsTable, traceVehiclesTable, serviceOrdersTable, clientsTable,
} from "@workspace/db";
import { type TraceTx, type TraceContext, TraceError, permit, idValue, reasonValue, traceEvent } from "./trace-context";
import { partFor, stockDelta, businessDay } from "./trace-stock";

async function unitFor(tx: TraceTx, ctx: TraceContext, id: number) {
  const [unit] = await tx.select().from(traceUnitsTable).where(and(eq(traceUnitsTable.id, id), eq(traceUnitsTable.userId, ctx.ownerId))).for("update");
  if (!unit) throw new TraceError(404, "Unidade não encontrada nesta empresa.");
  return unit;
}
async function installable(tx: TraceTx, ctx: TraceContext, unit: typeof traceUnitsTable.$inferSelect) {
  const part = await partFor(tx, ctx, unit.partId);
  const [lot] = await tx.select().from(traceLotsTable).where(eq(traceLotsTable.id, unit.lotId));
  if (unit.status !== "in_stock") throw new TraceError(409, "A unidade não está disponível no estoque.");
  if (unit.blocked || lot.blocked) throw new TraceError(409, `Peça ou lote bloqueado: ${unit.blockReason || lot.blockReason || "liberação autorizada necessária"}`);
  if (lot.expiresAt && lot.expiresAt < businessDay()) throw new TraceError(409, "Validade vencida. Esta unidade não pode ser instalada.");
  if (part.requiresInmetro && (!part.certificationNumber || !part.certificationSeal ||
      (part.certificationExpiresAt && part.certificationExpiresAt < businessDay()))) {
    throw new TraceError(409, "Categoria exige registro de certificação e selo Inmetro válidos no cadastro.");
  }
}
export async function lotAction(tx: TraceTx, ctx: TraceContext, action: string, payload: unknown) {
  permit(ctx, action === "release_lot" ? "release" : "operate");
  const b = z.object({ lotId: idValue, reason: reasonValue }).parse(payload);
  const [lot] = await tx.select().from(traceLotsTable).where(and(eq(traceLotsTable.id, b.lotId), eq(traceLotsTable.userId, ctx.ownerId))).for("update");
  if (!lot) throw new TraceError(404, "Lote não encontrado.");
  const blocked = action === "block_lot";
  if (lot.blocked === blocked) throw new TraceError(409, blocked ? "Lote já bloqueado." : "Lote já liberado.");
  await tx.update(traceLotsTable).set({
    blocked, ...(blocked ? { blockReason: b.reason, blockedBy: ctx.actorId, blockedAt: new Date() } : {}),
  }).where(eq(traceLotsTable.id, lot.id));
  await traceEvent(tx, ctx, { type: action, reason: b.reason, partId: lot.partId, lotId: lot.id, details: {
    before: lot, blocked, authorizedBy: ctx.actorId, authorizedRole: ctx.role,
  } });
  return lot.id;
}
export async function unitAction(tx: TraceTx, ctx: TraceContext, payload: unknown) {
  const b = z.object({
    unitId: idValue, type: z.enum(["install", "remove", "return", "warranty", "replace", "move", "block", "release", "return_supplier"]),
    reason: reasonValue,
    happenedAt: z.iso.datetime({ offset: true }).optional(),
    serviceOrderId: idValue.optional(), vehicleId: idValue.optional(),
    technicianName: z.string().trim().max(200).optional(),
    replacementUnitId: idValue.optional(), location: z.string().trim().max(300).optional(),
  }).parse(payload);
  permit(ctx, b.type === "release" ? "release" : "operate");
  const unit = await unitFor(tx, ctx, b.unitId);
  const happenedAt = b.happenedAt ? new Date(b.happenedAt) : new Date();
  if (happenedAt.getTime() > Date.now() + 60_000 || happenedAt.getTime() < unit.receivedAt.getTime() - 60_000) {
    throw new TraceError(400, "A data deve estar entre o recebimento da peça e o momento atual.");
  }
  const update: Partial<typeof traceUnitsTable.$inferInsert> = { updatedAt: new Date() };
  let installation: Record<string, unknown> | null = null;
  let delta = 0;
  if (b.type === "block" || b.type === "release") {
    const blocked = b.type === "block";
    if (unit.blocked === blocked) throw new TraceError(409, blocked ? "Unidade já bloqueada." : "Unidade já liberada. Verifique também o bloqueio do lote.");
    Object.assign(update, { blocked, ...(blocked ? { blockReason: b.reason, blockedBy: ctx.actorId, blockedAt: new Date() } : {}) });
  } else if (b.type === "install") {
    await installable(tx, ctx, unit);
    if (!b.serviceOrderId || !b.vehicleId || !b.technicianName) throw new TraceError(400, "Informe OS, veículo e técnico responsável.");
    const [order] = await tx.select().from(serviceOrdersTable).where(and(eq(serviceOrdersTable.id, b.serviceOrderId), eq(serviceOrdersTable.userId, ctx.ownerId)));
    const [vehicle] = await tx.select().from(traceVehiclesTable).where(and(eq(traceVehiclesTable.id, b.vehicleId), eq(traceVehiclesTable.userId, ctx.ownerId)));
    if (!order || !vehicle) throw new TraceError(404, "OS ou veículo não encontrado nesta empresa.");
    if (["cancelled", "delivered", "completed"].includes(order.status)) throw new TraceError(409, "Esta OS está encerrada ou cancelada.");
    if (!order.clientId || order.clientId !== vehicle.clientId) throw new TraceError(409, "A OS deve estar vinculada ao mesmo cliente do veículo.");
    const [client] = await tx.select().from(clientsTable).where(eq(clientsTable.id, vehicle.clientId));
    installation = { serviceOrderId: order.id, orderNumber: order.orderNumber, vehicleId: vehicle.id, plate: vehicle.plate, vin: vehicle.vin, vehicleModel: vehicle.model, clientId: vehicle.clientId, clientName: client?.name || order.clientName, technicianName: b.technicianName };
    Object.assign(update, { status: "installed", serviceOrderId: order.id, vehicleId: vehicle.id, technicianName: b.technicianName });
    delta = -1;
  } else if (b.type === "remove") {
    if (unit.status !== "installed") throw new TraceError(409, "Somente uma peça instalada pode ser retirada.");
    update.status = "removed";
    if (b.location) update.location = b.location;
  } else if (b.type === "return") {
    if (!["removed", "warranty", "replaced"].includes(unit.status)) throw new TraceError(409, "A peça precisa estar retirada, em garantia ou substituída para retornar ao estoque.");
    update.status = "in_stock"; delta = 1;
    update.location = b.location || unit.location;
    // Prior installations stay in immutable events, not in the current assignment.
    Object.assign(update, { serviceOrderId: null, vehicleId: null, technicianName: null });
  } else if (b.type === "warranty") {
    if (!["in_stock", "installed", "removed"].includes(unit.status)) throw new TraceError(409, "Situação incompatível com envio para garantia.");
    update.status = "warranty";
    if (unit.status === "in_stock") delta = -1;
  } else if (b.type === "return_supplier") {
    if (!["in_stock", "removed", "warranty", "replaced"].includes(unit.status)) throw new TraceError(409, "Retire a peça instalada antes de devolver ao fornecedor.");
    update.status = "returned";
    if (unit.status === "in_stock") delta = -1;
  } else if (b.type === "move") {
    if (!b.location) throw new TraceError(400, "Informe a nova localização.");
    if (!["in_stock", "removed", "warranty", "replaced"].includes(unit.status)) throw new TraceError(409, "Não é possível movimentar uma peça instalada ou devolvida.");
    update.location = b.location;
  } else if (b.type === "replace") {
    if (unit.status !== "installed" || !b.replacementUnitId || !b.technicianName) throw new TraceError(400, "Selecione uma peça instalada, a substituta e o técnico.");
    if (unit.id === b.replacementUnitId) throw new TraceError(400, "A peça substituta deve ser outra unidade.");
    const replacement = await unitFor(tx, ctx, b.replacementUnitId);
    if (replacement.partId !== unit.partId) throw new TraceError(409, "A substituta deve pertencer ao mesmo cadastro de peça.");
    await installable(tx, ctx, replacement);
    const [vehicle] = await tx.select().from(traceVehiclesTable).where(eq(traceVehiclesTable.id, unit.vehicleId!));
    const [order] = await tx.select().from(serviceOrdersTable).where(eq(serviceOrdersTable.id, unit.serviceOrderId!));
    const [client] = vehicle ? await tx.select().from(clientsTable).where(eq(clientsTable.id, vehicle.clientId)) : [];
    installation = { serviceOrderId: unit.serviceOrderId, orderNumber: order?.orderNumber, vehicleId: unit.vehicleId, plate: vehicle?.plate, vin: vehicle?.vin, vehicleModel: vehicle?.model, clientName: client?.name || order?.clientName, technicianName: b.technicianName };
    const [replacementInstalled] = await tx.update(traceUnitsTable).set({
      status: "installed", serviceOrderId: unit.serviceOrderId, vehicleId: unit.vehicleId,
      technicianName: b.technicianName, updatedAt: new Date(),
    }).where(eq(traceUnitsTable.id, replacement.id)).returning();
    await traceEvent(tx, ctx, {
      type: "install_replacement", unitId: replacement.id, partId: replacement.partId, lotId: replacement.lotId,
      reason: b.reason, happenedAt, details: { before: replacement, after: replacementInstalled, replacedUnitId: unit.id, installation },
    });
    update.status = "replaced"; delta = -1;
  }
  if (delta) await stockDelta(tx, ctx, unit.partId, delta, b.reason);
  const [after] = await tx.update(traceUnitsTable).set(update).where(eq(traceUnitsTable.id, unit.id)).returning();
  await traceEvent(tx, ctx, {
    type: b.type, unitId: unit.id, partId: unit.partId, lotId: unit.lotId, reason: b.reason, happenedAt,
    details: { before: unit, after, installation, replacementUnitId: b.replacementUnitId ?? null, authorizedBy: ctx.actorId, authorizedRole: ctx.role },
  });
  return unit.id;
}
