import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { randomUUID } from "node:crypto";
import {
  db, pool, productsTable, clientsTable, salesTable, billsTable, cashFlowTable, profileTable, stockMovementsTable, returnsTable,
} from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import { cancelSale, deleteBill, FinancialError, quickSale, recordSale, setBillPaid } from "./financial-operations";
import { checkout } from "./checkout";
import { returnSale } from "./sale-returns";

// Empty table structures only, never copies of customer records. All sessions in
// this test process use a random private schema, including concurrent sessions.
const schema = `financial_test_${randomUUID().replaceAll("-", "")}`;
const tables = ["products", "clients", "sales", "bills", "cash_flow", "profiles", "audit_logs", "trace_parts", "stock_movements", "returns", "yuki_coin_settings", "yuki_coin_wallets", "yuki_coin_transactions"];
const owner = "isolated-owner";
const otherOwner = "isolated-other-owner";
const input = {
  clientName: "Cliente teste", productName: "Café teste", paymentMethod: "Dinheiro",
  quantity: 1, installments: 1,
};

before(async () => {
  const client = await pool.connect();
  try {
    await client.query(`CREATE SCHEMA "${schema}"`);
    for (const table of tables) {
      await client.query(`CREATE TABLE "${schema}"."${table}" (LIKE public."${table}" INCLUDING ALL)`);
      if (table !== "profiles") {
        await client.query(`CREATE SEQUENCE "${schema}"."${table}_test_seq" OWNED BY "${schema}"."${table}".id`);
        await client.query(`ALTER TABLE "${schema}"."${table}" ALTER COLUMN id SET DEFAULT nextval('"${schema}"."${table}_test_seq"')`);
      }
    }
    // New pool clients also use this schema; the existing one is set explicitly.
    pool.options.options = `-c search_path=${schema}`;
    await client.query(`SET search_path TO "${schema}"`);
  } finally { client.release(); }
});

after(async () => {
  try { await pool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`); }
  finally { await pool.end(); }
});

async function reset() {
  await pool.query(`TRUNCATE ${tables.map(t => `"${schema}"."${t}"`).join(", ")} RESTART IDENTITY`);
}

async function fixture(stock = 5) {
  const [product] = await db.insert(productsTable).values({
    userId: owner, name: input.productName, price: "10.05", stock,
  }).returning();
  const [client] = await db.insert(clientsTable).values({
    userId: owner, name: input.clientName, cpf: "TEST", phone: "", code: 1001,
    totalPurchases: "20.00", totalPaid: "5.00", balance: "15.00",
  }).returning();
  return { product, client };
}

async function bill(type = "payable") {
  const [row] = await db.insert(billsTable).values({
    userId: owner, type, description: "Conta teste", amount: "20.10", dueDate: new Date(),
  }).returning();
  return row;
}

async function snapshot() {
  return {
    products: await db.select().from(productsTable),
    clients: await db.select().from(clientsTable),
    sales: await db.select().from(salesTable),
    bills: await db.select().from(billsTable),
    cash: await db.select().from(cashFlowTable),
    profiles: await db.select().from(profileTable),
    movements: await db.select().from(stockMovementsTable),
    returns: await db.select().from(returnsTable),
  };
}

async function netCash() {
  const rows = await db.execute(sql`select coalesce(sum(case when type = 'income' then amount else -amount end), 0)::text as net from cash_flow`);
  return Number(rows.rows[0].net);
}

async function expectFinancialError(fn: () => Promise<unknown>, status: number) {
  await assert.rejects(fn, (err: unknown) => err instanceof FinancialError && err.status === status);
}

async function failingCash<T>(run: () => Promise<T>) {
  await pool.query(`CREATE FUNCTION "${schema}".reject_cash() RETURNS trigger LANGUAGE plpgsql AS
    'BEGIN RAISE EXCEPTION ''isolated injected cash failure''; END;'`);
  await pool.query(`CREATE TRIGGER reject_cash BEFORE INSERT ON "${schema}".cash_flow
    FOR EACH ROW EXECUTE FUNCTION "${schema}".reject_cash()`);
  try { return await run(); }
  finally {
    await pool.query(`DROP TRIGGER reject_cash ON "${schema}".cash_flow`);
    await pool.query(`DROP FUNCTION "${schema}".reject_cash()`);
  }
}

test("isolated financial consistency against PostgreSQL", async (t) => {
  await t.test("every connection is isolated and tables start empty", async () => {
    const clients = await Promise.all([pool.connect(), pool.connect(), pool.connect()]);
    try {
      for (const c of clients) {
        const result = await c.query("select current_schema() as schema");
        assert.equal(result.rows[0].schema, schema);
      }
      assert.equal((await snapshot()).sales.length, 0);
    } finally { clients.forEach(c => c.release()); }
  });

  await t.test("sale updates all records using exactly the same cents", async () => {
    await reset(); await fixture();
    const { sale } = await recordSale(owner, { ...input, quantity: 2 });
    const state = await snapshot();
    assert.equal(state.products[0].stock, 3);
    assert.equal(state.clients[0].totalPurchases, "40.10");
    assert.equal(state.clients[0].balance, "35.10");
    assert.equal(sale.totalValue, "20.10");
    assert.equal(state.cash[0].amount, sale.totalValue);
    assert.equal(sale.cashEntryId, state.cash[0].id);
    assert.equal(state.profiles[0].points, 10);
  });

  await t.test("cash failure rolls back stock, customer, sale and points", async () => {
    await reset(); await fixture();
    const original = await snapshot();
    await failingCash(async () => assert.rejects(recordSale(owner, input)));
    assert.deepEqual(await snapshot(), original);
  });

  await t.test("failure at final audit step rolls back the complete sale", async () => {
    await reset(); await fixture();
    const original = await snapshot();
    await pool.query(`ALTER TABLE "${schema}".audit_logs ADD CONSTRAINT reject_audit CHECK (false)`);
    try { await assert.rejects(recordSale(owner, input)); }
    finally { await pool.query(`ALTER TABLE "${schema}".audit_logs DROP CONSTRAINT reject_audit`); }
    assert.deepEqual(await snapshot(), original);
  });

  await t.test("parallel buyers cannot sell the last unit twice", async () => {
    await reset(); await fixture(1);
    const results = await Promise.allSettled(Array.from({ length: 8 }, () => recordSale(owner, input)));
    assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
    const state = await snapshot();
    assert.equal(state.products[0].stock, 0);
    assert.equal(state.sales.length, 1);
    assert.equal(state.cash.length, 1);
    assert.equal(state.clients[0].totalPurchases, "30.05");
  });

  await t.test("parallel sale retries share one sale, ledger entry and award", async () => {
    await reset(); await fixture();
    const body = { ...input, requestId: "same-sale" };
    const results = await Promise.all(Array.from({ length: 6 }, () => recordSale(owner, body)));
    assert.equal(new Set(results.map(r => r.sale.id)).size, 1);
    assert.equal(results.filter(r => !r.replayed).length, 1);
    assert.equal((await snapshot()).products[0].stock, 4);
    assert.equal((await snapshot()).profiles[0].points, 10);
    await expectFinancialError(() => recordSale(owner, { ...body, quantity: 2 }), 409);
  });

  await t.test("different sales for one customer preserve both balance increments", async () => {
    await reset(); await fixture();
    await Promise.all([recordSale(owner, input), recordSale(owner, input)]);
    const state = await snapshot();
    assert.equal(state.clients[0].totalPurchases, "40.10");
    assert.equal(state.clients[0].balance, "35.10");
    assert.equal(state.cash.length, 2);
  });

  await t.test("cancel follows stable IDs after renames and reverses only once", async () => {
    await reset(); const { product, client } = await fixture();
    const { sale } = await recordSale(owner, { ...input, requestId: "cancel-sale" });
    await db.update(productsTable).set({ name: "Novo nome" }).where(eq(productsTable.id, product.id));
    await db.update(clientsTable).set({ name: "Outro nome" }).where(eq(clientsTable.id, client.id));
    await Promise.all(Array.from({ length: 6 }, () => cancelSale(owner, sale.id)));
    const state = await snapshot();
    assert.equal(state.products[0].stock, 5);
    assert.equal(state.clients[0].totalPurchases, "20.00");
    assert.equal(state.clients[0].balance, "15.00");
    assert.ok(state.sales[0].cancelledAt);
    assert.equal(state.cash.length, 2);
    assert.equal(await netCash(), 0);
    assert.equal(state.profiles[0].points, 0);
    await expectFinancialError(() => recordSale(owner, { ...input, requestId: "cancel-sale" }), 409);
  });

  await t.test("cancellation failure restores its original state", async () => {
    await reset(); await fixture();
    const { sale } = await recordSale(owner, input);
    const original = await snapshot();
    await failingCash(async () => assert.rejects(cancelSale(owner, sale.id)));
    assert.deepEqual(await snapshot(), original);
  });

  await t.test("quick sale shares atomic recording, retries and reversals", async () => {
    await reset(); const { product } = await fixture(1);
    const results = await Promise.all([
      quickSale(owner, product.id, "quick-retry"), quickSale(owner, product.id, "quick-retry"),
    ]);
    assert.equal(results[0].sale.id, results[1].sale.id);
    assert.equal((await snapshot()).cash.length, 1);
    await cancelSale(owner, results[0].sale.id);
    assert.equal((await snapshot()).products[0].stock, 1);
    assert.equal(await netCash(), 0);
  });

  await t.test("parallel bill payments and unpayments are idempotent across cycles", async () => {
    await reset(); const row = await bill();
    const paid = await Promise.all(Array.from({ length: 8 }, () => setBillPaid(owner, row.id, true)));
    assert.equal(new Set(paid.map(b => b.paidAt?.toISOString())).size, 1);
    assert.equal((await snapshot()).cash.length, 1);
    assert.equal(await netCash(), -20.1);
    await expectFinancialError(() => deleteBill(owner, row.id), 409);
    await Promise.all(Array.from({ length: 8 }, () => setBillPaid(owner, row.id, false)));
    assert.equal((await snapshot()).cash.length, 2);
    assert.equal(await netCash(), 0);
    await setBillPaid(owner, row.id, true);
    assert.equal((await snapshot()).cash.length, 3);
    assert.equal(await netCash(), -20.1);
    await setBillPaid(owner, row.id, false);
    await deleteBill(owner, row.id);
    assert.equal((await snapshot()).bills.length, 0);
    assert.equal(await netCash(), 0);
  });

  await t.test("receivable reversal uses the opposite cash direction", async () => {
    await reset(); const row = await bill("receivable");
    await setBillPaid(owner, row.id, true);
    assert.equal(await netCash(), 20.1);
    await setBillPaid(owner, row.id, false);
    assert.equal(await netCash(), 0);
  });

  await t.test("payment and unpayment failures roll back bill state", async () => {
    await reset(); const row = await bill();
    const original = await snapshot();
    await failingCash(async () => assert.rejects(setBillPaid(owner, row.id, true)));
    assert.deepEqual(await snapshot(), original);
    await setBillPaid(owner, row.id, true);
    const paid = await snapshot();
    await failingCash(async () => assert.rejects(setBillPaid(owner, row.id, false)));
    assert.deepEqual(await snapshot(), paid);
  });

  await t.test("cross-owner operations cannot change any record", async () => {
    await reset(); await fixture(); const row = await bill();
    const { sale } = await recordSale(owner, input);
    const original = await snapshot();
    await expectFinancialError(() => cancelSale(otherOwner, sale.id), 404);
    await expectFinancialError(() => setBillPaid(otherOwner, row.id, true), 404);
    await expectFinancialError(() => deleteBill(otherOwner, row.id), 404);
    assert.deepEqual(await snapshot(), original);
  });

  await t.test("legacy payments remain idempotent but unsafe historical reversals are rejected", async () => {
    await reset(); const row = await bill();
    await db.update(billsTable).set({ paidAt: new Date() }).where(eq(billsTable.id, row.id));
    const [oldSale] = await db.insert(salesTable).values({ ...input, userId: owner }).returning();
    const original = await snapshot();
    await setBillPaid(owner, row.id, true);
    await expectFinancialError(() => setBillPaid(owner, row.id, false), 409);
    await expectFinancialError(() => cancelSale(owner, oldSale.id), 409);
    assert.deepEqual(await snapshot(), original);
  });

  await t.test("invalid quantity, installment or money cannot modify records", async () => {
    await reset(); await fixture();
    const original = await snapshot();
    for (const changes of [{ quantity: -1 }, { quantity: 0 }, { quantity: 1.5 },
      { installments: 0 }, { totalValue: -1 }, { totalValue: Infinity }, { totalValue: NaN }]) {
      await expectFinancialError(() => recordSale(owner, { ...input, ...changes }), 400);
    }
    assert.deepEqual(await snapshot(), original);
  });

  await t.test("missing or ambiguous references cannot reverse an unrelated record", async () => {
    await reset(); const { product } = await fixture();
    const { sale } = await recordSale(owner, input);
    await db.delete(productsTable).where(eq(productsTable.id, product.id));
    await db.insert(productsTable).values({ userId: owner, name: input.productName, price: "10.05", stock: 99 });
    const original = await snapshot();
    await expectFinancialError(() => cancelSale(owner, sale.id), 409);
    assert.deepEqual(await snapshot(), original);
  });

  await t.test("PDV cart, discount, cash and stock commit atomically and settled client has no new debt", async () => {
    await reset(); const { product, client } = await fixture();
    const [second] = await db.insert(productsTable).values({ userId: owner, name: "Segundo produto", price: "5.05", stock: 3 }).returning();
    const body = { requestId: randomUUID(), clientId: client.id, paymentMethod: "dinheiro", discount: 1.01, expectedTotal: 14.09,
      items: [{ productId: product.id, quantity: 1 }, { productId: second.id, quantity: 1 }] };
    const result = await checkout(owner, body);
    assert.equal(result.sales.length, 2); assert.equal(await netCash(), 14.09);
    const state = await snapshot();
    assert.equal(state.movements.length, 2);
    assert.equal(Number(state.clients[0].balance), 15);
    assert.equal(Number(state.clients[0].totalPaid), 19.09);
    const retries = await Promise.all([checkout(owner, body), checkout(owner, body)]);
    assert(retries.every(r => r.replayed));
    assert.deepEqual(await snapshot(), state);
    await expectFinancialError(() => checkout(owner, { ...body, discount: 0 }), 409);
    assert.deepEqual(await snapshot(), state);
    await cancelSale(owner, result.sales[0].id); await cancelSale(owner, result.sales[1].id);
    assert.equal(await netCash(), 0);
    const reversed = await snapshot();
    assert.equal(Number(reversed.clients[0].totalPaid), 5);
    assert.equal(Number(reversed.clients[0].balance), 15);
    assert.equal(reversed.movements.length, 4);
  });

  await t.test("PDV failing second line or cash insert rolls back every line", async () => {
    await reset(); const { product } = await fixture();
    const [second] = await db.insert(productsTable).values({ userId: owner, name: "Sem estoque", price: "5.00", stock: 0 }).returning();
    const original = await snapshot();
    const body = { requestId: randomUUID(), paymentMethod: "pix", discount: 0, expectedTotal: 15.05,
      items: [{ productId: product.id, quantity: 1 }, { productId: second.id, quantity: 1 }] };
    await expectFinancialError(() => checkout(owner, body), 400);
    assert.deepEqual(await snapshot(), original);
    await failingCash(() => assert.rejects(checkout(owner, { ...body, requestId: randomUUID(), expectedTotal: 10.05, items: [body.items[0]] })));
    assert.deepEqual(await snapshot(), original);
  });

  await t.test("partial returns allocate cents, repeat once, preserve method and prevent excess/cancellation", async () => {
    await reset(); const { product } = await fixture();
    const result = await checkout(owner, { requestId: randomUUID(), paymentMethod: "pix", discount: 0.01, expectedTotal: 30.14, items: [{ productId: product.id, quantity: 3 }] });
    const body = { requestId: randomUUID(), saleId: result.sales[0].id, quantity: 1, reason: "Teste parcial" };
    const first = await returnSale(owner, body);
    assert.equal(Number(first.operation.amount), 10.04);
    const state = await snapshot();
    assert.equal(state.cash.at(-1)?.paymentMethod, "pix");
    const retries = await Promise.all([returnSale(owner, body), returnSale(owner, body)]);
    assert(retries.every(r => r.replayed));
    assert.deepEqual(await snapshot(), state);
    await expectFinancialError(() => returnSale(owner, { ...body, quantity: 2 }), 409);
    await expectFinancialError(() => cancelSale(owner, result.sales[0].id), 409);
    await expectFinancialError(() => returnSale(otherOwner, { ...body, requestId: randomUUID() }), 404);
    const last = await returnSale(owner, { ...body, requestId: randomUUID(), quantity: 2 });
    assert.equal(Number(last.operation.amount), 20.10);
    assert.equal(await netCash(), 0);
    assert.equal((await snapshot()).products[0].stock, 5);
    await expectFinancialError(() => returnSale(owner, { ...body, requestId: randomUUID() }), 409);
  });

  await t.test("exchange posts returned stock, replacement sale and only net difference; failure rolls back", async () => {
    await reset(); const { product } = await fixture();
    const [second] = await db.insert(productsTable).values({ userId: owner, name: "Troca", price: "12.05", stock: 3 }).returning();
    const result = await checkout(owner, { requestId: randomUUID(), paymentMethod: "debito", discount: 0, expectedTotal: 10.05, items: [{ productId: product.id, quantity: 1 }] });
    const body = { requestId: randomUUID(), saleId: result.sales[0].id, quantity: 1, reason: "Troca", replacementProductId: second.id, replacementQuantity: 1 };
    const original = await snapshot();
    await expectFinancialError(() => returnSale(owner, { ...body, replacementQuantity: 4 }), 400);
    assert.deepEqual(await snapshot(), original);
    const exchanged = await returnSale(owner, body);
    assert(exchanged.operation.replacementSaleId);
    assert.equal(await netCash(), 12.05);
    const state = await snapshot();
    assert.equal(state.products.find(p => p.id === product.id)?.stock, 5);
    assert.equal(state.products.find(p => p.id === second.id)?.stock, 2);
    assert.equal(state.returns.length, 1); assert.equal(state.movements.length, 3);
    assert(state.cash.every(c => c.paymentMethod === "debito"));
  });
});
