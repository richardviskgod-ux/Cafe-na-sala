import { and, or, eq, desc, ilike, sql, inArray, type SQL } from "drizzle-orm";
import { z } from "zod/v4";
import {
  db, traceUnitsTable as u, tracePartsTable as p, traceLotsTable as l,
  traceInvoicesTable as inv, traceVehiclesTable as v, traceEventsTable as e,
  traceMembershipsTable as members, productsTable as products, suppliersTable as suppliers,
  serviceOrdersTable as orders, clientsTable as clients, employeesTable as employees, usersTable as users,
} from "@workspace/db";
import { type TraceContext, permissions, day, TraceError } from "./trace-context";
import { businessDay } from "./trace-stock";

export const traceFilters = z.object({
  q: z.string().trim().max(200).optional(),
  partId: z.coerce.number().int().positive().optional(), lotId: z.coerce.number().int().positive().optional(),
  supplierId: z.coerce.number().int().positive().optional(), vehicleId: z.coerce.number().int().positive().optional(),
  status: z.enum(["in_stock", "installed", "removed", "warranty", "replaced", "returned", "blocked", "expired"]).optional(),
  from: day.optional(), to: day.optional(), page: z.coerce.number().int().min(1).max(100000).default(1),
  kind: z.enum(["units", "events"]).default("units"),
}).refine(f => !f.from || !f.to || f.from <= f.to, "O início do período deve ser anterior ao fim.");
type Filters = z.infer<typeof traceFilters>;
function eventPeriod(f: Filters) {
  // Calendar boundaries in the business timezone, including the entire final day.
  return and(
    f.from ? sql`${e.happenedAt} >= (${f.from}::date::timestamp at time zone 'America/Sao_Paulo')` : undefined,
    f.to ? sql`${e.happenedAt} < ((${f.to}::date + 1)::timestamp at time zone 'America/Sao_Paulo')` : undefined,
  );
}
function filterWhere(ctx: TraceContext, f: Filters) {
  const q = f.q?.replace(/^YUKI:UNIT:/i, "");
  const needle = q ? `%${q.replace(/[\\%_]/g, "\\$&")}%` : null;
  return and(
    eq(u.userId, ctx.ownerId),
    f.partId ? eq(u.partId, f.partId) : undefined, f.lotId ? eq(u.lotId, f.lotId) : undefined,
    f.supplierId ? eq(u.supplierId, f.supplierId) : undefined,
    f.vehicleId ? or(eq(u.vehicleId, f.vehicleId), sql`exists(select 1 from trace_events te where te.user_id=${ctx.ownerId} and te.unit_id=${u.id} and (te.details->'before'->>'vehicleId'=${String(f.vehicleId)} or te.details->'after'->>'vehicleId'=${String(f.vehicleId)}))`) : undefined,
    needle ? or(ilike(u.internalSerial, needle), ilike(u.manufacturerSerial, needle), ilike(p.internalCode, needle),
      ilike(products.name, needle), ilike(l.code, needle), ilike(p.gtin, needle), ilike(v.plate, needle), ilike(v.vin, needle), ilike(orders.orderNumber, needle),
      sql`exists(select 1 from trace_events te where te.user_id=${ctx.ownerId} and te.unit_id=${u.id} and te.details->'installation'->>'orderNumber' ilike ${needle})`,
      sql`exists(select 1 from trace_events te join trace_vehicles tv on (te.details->'before'->>'vehicleId'=tv.id::text or te.details->'after'->>'vehicleId'=tv.id::text) where te.user_id=${ctx.ownerId} and tv.user_id=${ctx.ownerId} and te.unit_id=${u.id} and (tv.plate ilike ${needle} or tv.vin ilike ${needle}))`,
    ) : undefined,
    f.status === "blocked" ? or(eq(u.blocked, true), eq(l.blocked, true)) :
      f.status === "expired" ? sql`${l.expiresAt} < ${businessDay()}::date` :
      f.status ? eq(u.status, f.status) : undefined,
    (f.from || f.to) ? sql`exists(select 1 from trace_events ${e} where ${e.userId}=${ctx.ownerId} and (${e.unitId}=${u.id} or (${e.unitId} is null and ${e.lotId}=${u.lotId})) and ${eventPeriod(f)})` : undefined,
  );
}
function unitsQuery() {
  return db.select({
    unit: u, part: p, lot: l, name: products.name, supplierName: suppliers.name,
    invoiceNumber: inv.number, vehicle: v, orderNumber: orders.orderNumber, clientName: clients.name,
  }).from(u).innerJoin(p, eq(u.partId, p.id)).innerJoin(products, eq(p.productId, products.id))
    .innerJoin(l, eq(u.lotId, l.id)).leftJoin(suppliers, eq(u.supplierId, suppliers.id))
    .leftJoin(inv, eq(u.invoiceId, inv.id)).leftJoin(v, eq(u.vehicleId, v.id))
    .leftJoin(orders, eq(u.serviceOrderId, orders.id)).leftJoin(clients, eq(v.clientId, clients.id));
}
type UnitRow = Awaited<ReturnType<typeof unitsQuery>>[number];
function formatUnit(row: UnitRow) {
  return {
    ...row.unit, partName: row.name, internalCode: row.part.internalCode, gtin: row.part.gtin,
    lotCode: row.lot.code, expiresAt: row.lot.expiresAt,
    unitBlocked: row.unit.blocked, lotBlocked: row.lot.blocked,
    blocked: row.unit.blocked || row.lot.blocked,
    blockReason: row.unit.blocked ? row.unit.blockReason : row.lot.blocked ? row.lot.blockReason : null,
    expired: !!row.lot.expiresAt && row.lot.expiresAt < businessDay(),
    supplierName: row.supplierName, invoiceNumber: row.invoiceNumber,
    plate: row.vehicle?.plate ?? null, vin: row.vehicle?.vin ?? null, vehicleModel: row.vehicle?.model ?? null,
    orderNumber: row.orderNumber, clientName: row.clientName,
  };
}
export async function traceWorkspaces(userId: string) {
  const shared = await db.select({ id: members.userId, role: members.role, firstName: users.firstName })
    .from(members).leftJoin(users, eq(users.id, members.userId)).where(eq(members.memberId, userId));
  return [{ id: userId, label: "Minha empresa", role: "owner" }, ...shared.map(s => ({
    id: s.id, role: s.role, label: s.firstName ? `Empresa de ${s.firstName}` : "Empresa compartilhada",
  }))];
}
export async function getTraceWorkspace(ctx: TraceContext, f: Filters) {
  const where = filterWhere(ctx, f);
  const [rows, counts, partRows, lots, supplierRows, invoices, vehicles, orderRows, clientRows, technicianRows, productRows, memberRows, recentEvents, stats] = await Promise.all([
    unitsQuery().where(where).orderBy(desc(u.id)).limit(50).offset((f.page - 1) * 50),
    db.select({ total: sql<number>`count(*)::int` }).from(u).innerJoin(p, eq(u.partId, p.id))
      .innerJoin(products, eq(p.productId, products.id)).innerJoin(l, eq(u.lotId, l.id))
      .leftJoin(v, eq(u.vehicleId, v.id)).leftJoin(orders, eq(u.serviceOrderId, orders.id)).where(where),
    db.select({ part: p, product: products }).from(p).innerJoin(products, eq(p.productId, products.id)).where(eq(p.userId, ctx.ownerId)).orderBy(desc(p.id)),
    db.select().from(l).where(eq(l.userId, ctx.ownerId)).orderBy(desc(l.id)),
    db.select({ id: suppliers.id, name: suppliers.name }).from(suppliers).where(eq(suppliers.userId, ctx.ownerId)),
    db.select().from(inv).where(eq(inv.userId, ctx.ownerId)).orderBy(desc(inv.id)),
    db.select({ vehicle: v, clientName: clients.name }).from(v).innerJoin(clients, eq(v.clientId, clients.id)).where(eq(v.userId, ctx.ownerId)),
    db.select({ id: orders.id, orderNumber: orders.orderNumber, status: orders.status, clientId: orders.clientId, clientName: orders.clientName, technicianName: orders.technicianName }).from(orders).where(eq(orders.userId, ctx.ownerId)),
    db.select({ id: clients.id, name: clients.name }).from(clients).where(eq(clients.userId, ctx.ownerId)),
    db.select({ id: employees.id, name: employees.name }).from(employees).where(and(eq(employees.userId, ctx.ownerId), eq(employees.active, true))),
    db.select({ id: products.id, name: products.name, stock: products.stock, price: products.price }).from(products).where(eq(products.userId, ctx.ownerId)),
    ctx.role === "owner" ? db.select({ id: members.id, memberId: members.memberId, role: members.role, name: users.firstName, email: users.email }).from(members).leftJoin(users, eq(users.id, members.memberId)).where(eq(members.userId, ctx.ownerId)) : Promise.resolve([]),
    db.select().from(e).where(eq(e.userId, ctx.ownerId)).orderBy(desc(e.recordedAt), desc(e.id)).limit(30),
    db.select({
      total: sql<number>`count(*)::int`,
      available: sql<number>`count(*) filter(where ${u.status}='in_stock' and not ${u.blocked} and not ${l.blocked} and (${l.expiresAt} is null or ${l.expiresAt}>=${businessDay()}::date))::int`,
      installed: sql<number>`count(*) filter(where ${u.status}='installed')::int`,
      blocked: sql<number>`count(*) filter(where ${u.blocked} or ${l.blocked})::int`,
      expired: sql<number>`count(*) filter(where ${l.expiresAt}<${businessDay()}::date)::int`,
    }).from(u).innerJoin(l, eq(u.lotId, l.id)).where(eq(u.userId, ctx.ownerId)),
  ]);
  return {
    workspaceId: ctx.ownerId, role: ctx.role, permissions: permissions(ctx.role),
    parts: partRows.map(r => ({ ...r.part, name: r.product.name, stock: r.product.stock, price: Number(r.product.price), costPrice: Number(r.product.costPrice) })),
    lots, units: rows.map(formatUnit), total: Number(counts[0].total), page: f.page, pageSize: 50,
    suppliers: supplierRows, invoices: invoices.map(r => ({ ...r, total: Number(r.total) })),
    vehicles: vehicles.map(r => ({ ...r.vehicle, clientName: r.clientName })), orders: orderRows,
    clients: clientRows, technicians: technicianRows, products: productRows.map(r => ({ ...r, price: Number(r.price) })),
    members: memberRows.map(r => ({ ...r, name: r.name || r.email || "Conta compartilhada" })),
    recentEvents, stats: stats[0],
    recall: { available: false, message: "Consulta automática de recall não configurada. Nenhuma consulta oficial foi realizada; utilize um serviço oficial ou integração autorizada antes de registrar conclusões." },
  };
}
export async function getTraceUnit(ctx: TraceContext, id: number) {
  const [row] = await unitsQuery().where(and(eq(u.userId, ctx.ownerId), eq(u.id, id)));
  if (!row) throw new TraceError(404, "Unidade não encontrada.");
  const events = await db.select().from(e).where(and(eq(e.userId, ctx.ownerId), or(
    eq(e.unitId, id),
    and(sql`${e.unitId} is null`, eq(e.lotId, row.unit.lotId)),
    and(sql`${e.unitId} is null and ${e.lotId} is null`, eq(e.partId, row.unit.partId)),
  ))).orderBy(desc(e.happenedAt), desc(e.id));
  return { unit: formatUnit(row), events };
}
function cell(value: unknown) {
  const text = value == null ? "" : typeof value === "object" ? JSON.stringify(value) : String(value);
  return `"${(/^[=+\-@\t\r\n]/.test(text) ? "'" + text : text).replace(/"/g, '""')}"`;
}
export async function exportTrace(ctx: TraceContext, f: Filters) {
  const rows = await unitsQuery().where(filterWhere(ctx, f)).orderBy(desc(u.id)).limit(20001);
  if (rows.length > 20000) throw new TraceError(413, "Mais de 20 mil unidades. Restrinja os filtros para exportar.");
  const units = rows.map(formatUnit);
  let lines: unknown[][];
  if (f.kind === "events") {
    const unitIds = units.map(r => r.id), lotIds = [...new Set(units.map(r => r.lotId))], partIds = [...new Set(units.map(r => r.partId))];
    const events = unitIds.length ? await db.select().from(e).where(and(eq(e.userId, ctx.ownerId), eventPeriod(f), or(
      inArray(e.unitId, unitIds), and(sql`${e.unitId} is null`, inArray(e.lotId, lotIds)),
      and(sql`${e.unitId} is null and ${e.lotId} is null`, inArray(e.partId, partIds)),
    ))).orderBy(desc(e.happenedAt), desc(e.id)).limit(50001) : [];
    if (events.length > 50000) throw new TraceError(413, "Mais de 50 mil eventos. Restrinja o período.");
    const index = new Map(units.map(unit => [unit.id, unit]));
    lines = [["Evento", "Unidade interna", "Série fabricante", "Peça", "Lote", "Tipo", "Motivo", "Responsável", "Data da operação", "Registrado em", "Contexto original e vínculos"]];
    for (const event of events) {
      const unit = index.get(event.unitId!);
      lines.push([event.id, unit?.internalSerial, unit?.manufacturerSerial, unit?.partName, unit?.lotCode, event.type, event.reason, event.actorName, event.happenedAt.toISOString(), event.recordedAt.toISOString(), event.details]);
    }
  } else {
    lines = [["ID interno", "Código peça", "Descrição", "GTIN/EAN", "Série fabricante", "Lote", "Validade", "Situação", "Bloqueada", "Motivo", "Local", "Fornecedor", "Documento entrada", "OS", "Veículo", "Placa", "VIN", "Cliente", "Técnico", "Recebida em", "Atualizada em"]];
    for (const unit of units) lines.push([unit.internalSerial, unit.internalCode, unit.partName, unit.gtin, unit.manufacturerSerial, unit.lotCode, unit.expiresAt, unit.status, unit.blocked ? "Sim" : "Não", unit.blockReason, unit.location, unit.supplierName, unit.invoiceNumber, unit.orderNumber, unit.vehicleModel, unit.plate, unit.vin, unit.clientName, unit.technicianName, unit.receivedAt.toISOString(), unit.updatedAt.toISOString()]);
  }
  return "\uFEFF" + lines.map(line => line.map(cell).join(";")).join("\r\n");
}
