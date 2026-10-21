import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { randomUUID } from "node:crypto";
import { eq, and, sql } from "drizzle-orm";
import {
  db, pool, usersTable, clientsTable, serviceOrdersTable, traceUnitsTable, productsTable,
  tracePartsTable, traceEventsTable, auditLogsTable, priceHistoryTable,
} from "@workspace/db";
import { GetTraceWorkspaceResponse, GetTraceUnitResponse } from "@workspace/api-zod";
import { performTraceAction } from "./trace-actions";
import { traceContext, TraceError, validGtin, type TraceContext } from "./trace-context";
import { getTraceWorkspace, getTraceUnit, traceFilters, exportTrace, traceWorkspaces } from "./trace-queries";
import { quickSale, FinancialError } from "./financial-operations";

// Structures only: every connection is redirected to this private empty schema.
const schema = `trace_test_${randomUUID().replaceAll("-", "")}`;
const tables = ["users", "products", "clients", "suppliers", "documents", "service_orders",
  "employees", "audit_logs", "stock_movements", "price_history", "trace_parts", "trace_lots", "trace_vehicles", "trace_invoices",
  "trace_units", "trace_events", "trace_memberships", "trace_requests",
  "sales", "cash_flow", "bills", "profiles"];
const owner = "trace-test-owner";
const ctx: TraceContext = { ownerId: owner, actorId: owner, actorName: "Responsável teste", role: "owner" };
const action = (name: string, payload: Record<string, unknown>, context = ctx, requestId = randomUUID()) =>
  performTraceAction(context, { action: name, payload, requestId });
const defaults = traceFilters.parse({});
let fixtureIndex = 0;
before(async () => {
  const client = await pool.connect();
  try {
    await client.query(`CREATE SCHEMA "${schema}"`);
    for (const table of tables) {
      await client.query(`CREATE TABLE "${schema}"."${table}" (LIKE public."${table}" INCLUDING ALL)`);
      if (!["users", "profiles"].includes(table)) {
        await client.query(`CREATE SEQUENCE "${schema}"."${table}_isolated_seq" OWNED BY "${schema}"."${table}".id`);
        await client.query(`ALTER TABLE "${schema}"."${table}" ALTER COLUMN id SET DEFAULT nextval('"${schema}"."${table}_isolated_seq"')`);
      }
    }
    pool.options.options = `-c search_path=${schema}`;
    await client.query(`SET search_path TO "${schema}"`);
  } finally { client.release(); }
});
after(async () => {
  try { await pool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`); }
  finally { await pool.end(); }
});
async function fixture(overrides: Record<string, unknown> = {}) {
  fixtureIndex++;
  await db.insert(usersTable).values([
    { id: owner, firstName: "Dono" }, { id: "trace-viewer", firstName: "Consulta" },
    { id: "trace-tech", firstName: "Técnico" }, { id: "trace-other", firstName: "Outra empresa" },
  ]).onConflictDoNothing();
  const [client] = await db.insert(clientsTable).values({ userId: owner, name: "Cliente isolado", cpf: "TEST", phone: "", code: fixtureIndex }).returning();
  const supplier = await action("create_supplier", { name: "Fornecedor isolado" });
  const invoice = await action("create_invoice", { supplierId: supplier.id, number: String(fixtureIndex), series: "1", issuedAt: "2026-01-10", total: 150 });
  const partInput = {
    name: `Peça teste ${fixtureIndex}`, internalCode: `TEST-${fixtureIndex}`, description: "Descrição completa",
    manufacturer: "Fabricante", brand: "Marca", model: "Modelo", gtin: "7894900011517",
    trackingMode: "serial", price: 70, costPrice: 40, requiresInmetro: false, ...overrides,
  };
  const part = await action("create_part", partInput);
  const vehicle = await action("create_vehicle", {
    clientId: client.id, plate: `ABC${String(fixtureIndex).padStart(4, "0")}`,
    vin: String(90000000000000000n + BigInt(fixtureIndex)), model: "Veículo de teste",
  });
  const [order] = await db.insert(serviceOrdersTable).values({
    userId: owner, orderNumber: `OS-TRACE-${fixtureIndex}`, clientId: client.id, clientName: client.name, status: "open",
  }).returning();
  await action("receive", { partId: part.id, source: "purchase", quantity: 3, lotCode: `LOTE-${fixtureIndex}`, expiresAt: "2030-12-31",
    invoiceId: invoice.id, manufacturerSerials: [1, 2, 3].map(i => `SER-${fixtureIndex}-${i}`), location: "Estante A" });
  const units = await db.select().from(traceUnitsTable).where(eq(traceUnitsTable.partId, part.id!)).orderBy(traceUnitsTable.id);
  const [partRow] = await db.select().from(tracePartsTable).where(eq(tracePartsTable.id, part.id!));
  return { client, supplier, invoice, part, partInput, partRow, vehicle, order, units };
}
async function physical(productId: number) {
  const [p] = await db.select().from(productsTable).where(eq(productsTable.id, productId));
  return p.stock;
}
test("rastreabilidade persistente e isolada", async t => {
  await t.test("identificadores independentes, contrato da API e documentos reais relacionados", async () => {
    const f = await fixture();
    assert.equal(await physical(f.partRow.productId), 3);
    assert.equal(new Set(f.units.map(u => u.internalSerial)).size, 3);
    assert.ok(f.units.every(u => u.internalSerial.startsWith("YUKI-") && u.internalSerial !== f.partInput.gtin));
    const data = await getTraceWorkspace(ctx, traceFilters.parse({ partId: f.part.id }));
    GetTraceWorkspaceResponse.parse(JSON.parse(JSON.stringify(data)));
    assert.equal(data.total, 3);
    assert.equal(data.recall.available, false);
    assert.ok(validGtin("7894900011517"));
    assert.equal(validGtin("7894900011518"), false);
    await assert.rejects(() => action("create_part", { ...f.partInput, internalCode: "BAD", gtin: "7894900011518" }));
  });
  await t.test("instalação, repetição e concorrência não dão baixa dupla", async () => {
    const f = await fixture();
    const payload = { unitId: f.units[0].id, type: "install", reason: "Instalação autorizada", serviceOrderId: f.order.id, vehicleId: f.vehicle.id, technicianName: "Técnico A" };
    const request = randomUUID();
    await action("unit_event", payload, ctx, request);
    await action("unit_event", payload, ctx, request);
    assert.equal(await physical(f.partRow.productId), 2);
    await assert.rejects(() => action("unit_event", { ...payload, reason: "Outra solicitação" }, ctx, request), (e: unknown) => e instanceof TraceError && e.status === 409);
    const parallel = await Promise.allSettled([action("unit_event", { ...payload, unitId: f.units[1].id }), action("unit_event", { ...payload, unitId: f.units[1].id })]);
    assert.equal(parallel.filter(r => r.status === "fulfilled").length, 1);
    assert.equal(await physical(f.partRow.productId), 1);
    const history = await getTraceUnit(ctx, f.units[0].id);
    GetTraceUnitResponse.parse(JSON.parse(JSON.stringify(history)));
    const install = history.events.find(e => e.type === "install")!;
    assert.equal((install.details.installation as Record<string, unknown>).vin, String(90000000000000000n + BigInt(fixtureIndex)));
    for (const q of [f.units[0].internalSerial, f.order.orderNumber]) {
      const result = await getTraceWorkspace(ctx, traceFilters.parse({ q }));
      assert.ok(result.units.some(u => u.id === f.units[0].id));
    }
    await assert.rejects(() => quickSale(owner, f.partRow.productId), (e: unknown) => e instanceof FinancialError && e.status === 409);
  });
  await t.test("bloqueios, autorização de liberação e revogação imediata de perfil", async () => {
    const f = await fixture();
    const membership = await action("grant_access", { identity: "trace-tech", role: "technician" });
    const [user] = await db.select().from(usersTable).where(eq(usersTable.id, "trace-tech"));
    const tech = await traceContext(user, owner);
    await action("block_lot", { lotId: f.units[0].lotId, reason: "Suspeita de origem" }, tech);
    await assert.rejects(() => action("unit_event", { unitId: f.units[0].id, type: "install", reason: "Tentativa bloqueada", serviceOrderId: f.order.id, vehicleId: f.vehicle.id, technicianName: "Técnico" }), /bloqueado/);
    await assert.rejects(() => action("release_lot", { lotId: f.units[0].lotId, reason: "Sem autorização" }, tech), (e: unknown) => e instanceof TraceError && e.status === 403);
    await action("release_lot", { lotId: f.units[0].lotId, reason: "Origem conferida pelo responsável" });
    await action("unit_event", { unitId: f.units[0].id, type: "block", reason: "Unidade suspeita" }, tech);
    await action("unit_event", { unitId: f.units[0].id, type: "release", reason: "Liberação autorizada após análise" });
    await action("revoke_access", { id: membership.id });
    await assert.rejects(() => action("unit_event", { unitId: f.units[1].id, type: "block", reason: "Acesso revogado" }, tech), (e: unknown) => e instanceof TraceError && e.status === 403);
    await action("grant_access", { identity: "trace-viewer", role: "viewer" });
    const [viewerUser] = await db.select().from(usersTable).where(eq(usersTable.id, "trace-viewer"));
    const viewer = await traceContext(viewerUser, owner);
    assert.equal((await getTraceWorkspace(viewer, defaults)).permissions.operate, false);
    await assert.rejects(() => action("receive", { partId: f.part.id, source: "purchase", quantity: 1, invoiceId: f.invoice.id, location: "A" }, viewer), (e: unknown) => e instanceof TraceError && e.status === 403);
    assert.ok((await traceWorkspaces(viewerUser.id)).some(w => w.id === owner));
  });
  await t.test("substituição, retirada, garantia e devolução preservam vínculos e saldo", async () => {
    const f = await fixture();
    await action("unit_event", { unitId: f.units[0].id, type: "install", reason: "Instalação inicial", serviceOrderId: f.order.id, vehicleId: f.vehicle.id, technicianName: "Técnico A" });
    await action("unit_event", { unitId: f.units[0].id, type: "replace", replacementUnitId: f.units[1].id, technicianName: "Técnico B", reason: "Substituição em garantia" });
    assert.equal(await physical(f.partRow.productId), 1);
    const old = await getTraceUnit(ctx, f.units[0].id);
    assert.equal(old.unit.status, "replaced");
    const replacement = await getTraceUnit(ctx, f.units[1].id);
    assert.equal(replacement.unit.serviceOrderId, f.order.id);
    await action("unit_event", { unitId: f.units[1].id, type: "remove", reason: "Retirada para inspeção" });
    await action("unit_event", { unitId: f.units[1].id, type: "warranty", reason: "Análise do fabricante" });
    await action("unit_event", { unitId: f.units[1].id, type: "return", reason: "Retorno aprovado", location: "Estante B" });
    assert.equal(await physical(f.partRow.productId), 2);
    await assert.rejects(() => action("unit_event", { unitId: f.units[1].id, type: "return", reason: "Retorno repetido" }), /precisa estar/);
    const byVehicle = await getTraceWorkspace(ctx, traceFilters.parse({ vehicleId: f.vehicle.id }));
    assert.ok(byVehicle.units.some(u => u.id === f.units[1].id), "pesquisa mantém instalações anteriores");
    await action("unit_event", { unitId: f.units[1].id, type: "return_supplier", reason: "Devolução ao fornecedor" });
    assert.equal(await physical(f.partRow.productId), 1);
  });
  await t.test("estoque existente não soma quantidade e série duplicada reverte toda a entrada", async () => {
    const f = await fixture();
    await db.update(productsTable).set({ stock: 5 }).where(eq(productsTable.id, f.partRow.productId));
    await action("receive", { partId: f.part.id, source: "existing_stock", quantity: 2, location: "Identificado" });
    assert.equal(await physical(f.partRow.productId), 5);
    await assert.rejects(() => action("receive", { partId: f.part.id, source: "existing_stock", quantity: 1, location: "Sem saldo" }), /maior que/);
    const before = await db.select().from(traceUnitsTable).where(eq(traceUnitsTable.partId, f.part.id!));
    await assert.rejects(() => action("receive", { partId: f.part.id, source: "purchase", quantity: 1, invoiceId: f.invoice.id, manufacturerSerials: [f.units[0].manufacturerSerial], location: "Duplicada" }));
    assert.equal((await db.select().from(traceUnitsTable).where(eq(traceUnitsTable.partId, f.part.id!))).length, before.length);
    assert.equal(await physical(f.partRow.productId), 5);
  });
  await t.test("validade e certificação declarada impedem instalação irregular", async () => {
    const f = await fixture({ requiresInmetro: true });
    const payload = { unitId: f.units[0].id, type: "install", reason: "Verificação de requisitos", serviceOrderId: f.order.id, vehicleId: f.vehicle.id, technicianName: "Técnico" };
    await assert.rejects(() => action("unit_event", payload), /Inmetro/);
    await action("update_part", { ...f.partInput, id: f.part.id, price: 75, certificationNumber: "REGISTRO-DECLARADO", certificationSeal: "SELO-DECLARADO", certificationExpiresAt: "2030-01-01" });
    const [priceChange] = await db.select().from(priceHistoryTable).where(eq(priceHistoryTable.productId, f.partRow.productId));
    assert.equal(priceChange.oldPrice, "70.00");
    assert.equal(priceChange.newPrice, "75.00");
    await action("unit_event", payload);
    await action("receive", { partId: f.part.id, source: "purchase", quantity: 1, lotCode: "VENCIDO", expiresAt: "2020-01-01", invoiceId: f.invoice.id, location: "Quarentena" });
    const expired = await getTraceWorkspace(ctx, traceFilters.parse({ partId: f.part.id, status: "expired" }));
    assert.equal(expired.total, 1);
    await assert.rejects(() => action("unit_event", { ...payload, unitId: expired.units[0].id }), /vencida/);
  });
  await t.test("isolamento de empresa, filtros de período e CSV auditável", async () => {
    const f = await fixture();
    const other: TraceContext = { ownerId: "trace-other", actorId: "trace-other", actorName: "Outro", role: "owner" };
    assert.equal((await getTraceWorkspace(other, defaults)).total, 0);
    await assert.rejects(() => getTraceUnit(other, f.units[0].id), /não encontrada/);
    await assert.rejects(() => action("unit_event", { unitId: f.units[0].id, type: "block", reason: "Outra empresa" }, other), /não encontrada/);
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
    const filtered = await getTraceWorkspace(ctx, traceFilters.parse({ from: today, to: today, partId: f.part.id }));
    assert.equal(filtered.total, 3);
    await action("unit_event", { unitId: f.units[0].id, type: "block", reason: "=Fórmula não executável" });
    const csv = await exportTrace(ctx, traceFilters.parse({ partId: f.part.id, kind: "events" }));
    assert.ok(csv.startsWith("\uFEFF"));
    assert.ok(csv.includes("\"'=Fórmula não executável\""));
    assert.ok((await exportTrace(ctx, traceFilters.parse({ partId: f.part.id }))).includes(f.units[0].internalSerial));
  });
  await t.test("falha de auditoria desfaz instalação, baixa e evento", async () => {
    const f = await fixture();
    await pool.query(`CREATE FUNCTION "${schema}".reject_install_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action='install' THEN RAISE EXCEPTION 'isolated audit failure'; END IF; RETURN NEW; END $$`);
    await pool.query(`CREATE TRIGGER reject_install BEFORE INSERT ON "${schema}".audit_logs FOR EACH ROW EXECUTE FUNCTION "${schema}".reject_install_audit()`);
    try {
      await assert.rejects(() => action("unit_event", { unitId: f.units[0].id, type: "install", reason: "Falha isolada", serviceOrderId: f.order.id, vehicleId: f.vehicle.id, technicianName: "Técnico" }));
      assert.equal(await physical(f.partRow.productId), 3);
      assert.equal((await getTraceUnit(ctx, f.units[0].id)).unit.status, "in_stock");
      const events = await db.select().from(traceEventsTable).where(and(eq(traceEventsTable.unitId, f.units[0].id), eq(traceEventsTable.type, "install")));
      assert.equal(events.length, 0);
    } finally { await pool.query(`DROP TRIGGER reject_install ON "${schema}".audit_logs`); }
  });
});
