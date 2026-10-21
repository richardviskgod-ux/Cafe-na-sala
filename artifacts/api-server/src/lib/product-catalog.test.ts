import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { randomUUID } from "node:crypto";
import { db, pool, productsTable, productImagesTable, tracePartsTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import { catalogSerial, ProductError, readProducts, readProductPhotos, saveCatalogProduct } from "./product-catalog";
import { productPhotoNamespace } from "./product-photo-path";

const schema = `product_test_${randomUUID().replaceAll("-", "")}`;
const owner = "isolated-product-owner";
const other = "isolated-other-owner";
const photo = (actor = owner, zoom = 1) => ({
  objectPath: `/objects/uploads/${productPhotoNamespace(actor)}/${randomUUID()}`, zoom,
});
const product = (photos = [photo()]) => ({ name: "Produto <teste>", price: 30.5, stock: 4, minStock: 2, costPrice: 12, category: "Teste", sku: "SKU", photos });
const status = (n: number) => (e: unknown) => e instanceof ProductError && e.status === n;

before(async () => {
  const client = await pool.connect();
  try {
    await client.query(`CREATE SCHEMA "${schema}"`);
    for (const table of ["products", "product_images", "trace_parts", "audit_logs"]) {
      await client.query(`CREATE TABLE "${schema}"."${table}" (LIKE public."${table}" INCLUDING ALL)`);
      await client.query(`CREATE SEQUENCE "${schema}"."${table}_test_seq" OWNED BY "${schema}"."${table}".id`);
      await client.query(`ALTER TABLE "${schema}"."${table}" ALTER COLUMN id SET DEFAULT nextval('"${schema}"."${table}_test_seq"')`);
    }
    pool.options.options = `-c search_path=${schema},public`;
    await client.query(`SET search_path TO "${schema}",public`);
  } finally { client.release(); }
});
after(async () => {
  await pool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
  await pool.end();
});

test("catálogo: séries, galeria persistente e proteção de dados", async t => {
  await t.test("produtos existentes recebem série estável sem recriação ou alteração de estoque", async () => {
    const legacy = `/objects/uploads/${randomUUID()}`;
    const [old] = await db.insert(productsTable).values({ userId: owner, name: "Legado", price: "15", stock: 7, imageUrl: legacy }).returning();
    const [p] = await readProducts(owner, old.id);
    assert.equal(p.serialNumber, catalogSerial(old.id));
    assert.equal(p.photoCount, 1);
    assert.deepEqual(await readProductPhotos(owner, old.id), { photoVersion: 0, photos: [{ objectPath: legacy, zoom: 1 }] });
    await saveCatalogProduct(owner, { name: "Nome alterado", photos: [{ objectPath: legacy, zoom: 0.75 }], photoVersion: 0 }, old.id);
    const [updated] = await readProducts(owner, old.id);
    assert.equal(updated.serialNumber, p.serialNumber);
    assert.equal(updated.stock, 7);
    assert.equal(updated.imageZoom, 0.75);
  });
  await t.test("36 fotos sem limite artificial, ordenação, zoom e demais campos são persistidos juntos", async () => {
    const photos = Array.from({ length: 36 }, (_, i) => photo(owner, i % 2 ? 1.5 : 1));
    const id = await saveCatalogProduct(owner, product(photos));
    const [p] = await readProducts(owner, id);
    assert.equal(p.photoCount, 36);
    assert.equal(p.costPrice, 12);
    assert.equal(p.sku, "SKU");
    assert.deepEqual((await readProductPhotos(owner, id)).photos, photos);
    const reordered = [photos[2], photos[1], photos[0]];
    await saveCatalogProduct(owner, { photos: reordered, photoVersion: p.photoVersion }, id);
    const [changed] = await readProducts(owner, id);
    assert.equal(changed.imageUrl, photos[2].objectPath);
    assert.equal(changed.photoCount, 3);
    assert.equal(changed.serialNumber, p.serialNumber);
  });
  await t.test("outro proprietário não lê, edita nem anexa fotos de outra conta", async () => {
    const id = await saveCatalogProduct(owner, product());
    assert.deepEqual(await readProducts(other, id), []);
    await assert.rejects(readProductPhotos(other, id), status(404));
    await assert.rejects(saveCatalogProduct(other, { name: "Não pode" }, id), status(404));
    await assert.rejects(saveCatalogProduct(owner, product([photo(other)])), status(403));
    assert.equal((await readProducts(owner, id))[0].name, "Produto <teste>");
  });
  await t.test("duas sessões não sobrescrevem silenciosamente as fotos", async () => {
    const id = await saveCatalogProduct(owner, product());
    const outcomes = await Promise.allSettled([
      saveCatalogProduct(owner, { photos: [photo(owner, 0.5)], photoVersion: 1 }, id),
      saveCatalogProduct(owner, { photos: [photo(owner, 3)], photoVersion: 1 }, id),
    ]);
    assert.equal(outcomes.filter(o => o.status === "fulfilled").length, 1);
    const rejected = outcomes.find(o => o.status === "rejected") as PromiseRejectedResult;
    assert.ok(status(409)(rejected.reason));
    assert.equal((await readProductPhotos(owner, id)).photoVersion, 2);
  });
  await t.test("falha na auditoria reverte dados básicos, imagens e versão", async () => {
    const id = await saveCatalogProduct(owner, product());
    const before = await readProductPhotos(owner, id);
    await pool.query(`ALTER TABLE "${schema}".audit_logs ADD CONSTRAINT reject_product_audit CHECK (false) NOT VALID`);
    try {
      await assert.rejects(saveCatalogProduct(owner, { name: "Não salvar", photos: [photo()], photoVersion: 1 }, id));
    } finally {
      await pool.query(`ALTER TABLE "${schema}".audit_logs DROP CONSTRAINT reject_product_audit`);
    }
    assert.equal((await readProducts(owner, id))[0].name, "Produto <teste>");
    assert.deepEqual(await readProductPhotos(owner, id), before);
  });
  await t.test("produto rastreado permite fotos, mas continua protegendo dados e estoque", async () => {
    const id = await saveCatalogProduct(owner, product());
    await db.insert(tracePartsTable).values({ userId: owner, productId: id, internalCode: `TRACE-${id}` });
    assert.equal((await readProducts(owner, id))[0].isTracked, true);
    await saveCatalogProduct(owner, { photos: [photo(owner, 1.3)], photoVersion: 1 }, id);
    await assert.rejects(saveCatalogProduct(owner, { stock: 50 }, id), status(409));
    assert.equal((await readProducts(owner, id))[0].stock, 4);
  });
  await t.test("remover todas as fotos limpa a capa sem apagar o produto", async () => {
    const id = await saveCatalogProduct(owner, product());
    await saveCatalogProduct(owner, { photos: [], photoVersion: 1 }, id);
    const [p] = await readProducts(owner, id);
    assert.equal(p.imageUrl, null);
    assert.equal(p.photoCount, 0);
    assert.deepEqual((await readProductPhotos(owner, id)).photos, []);
    const rows = await db.select().from(productImagesTable).where(eq(productImagesTable.productId, id));
    assert.equal(rows.length, 0);
  });
  await t.test("rejeita zoom inválido, foto duplicada e galeria sem controle de versão", async () => {
    const id = await saveCatalogProduct(owner, product());
    await assert.rejects(saveCatalogProduct(owner, { photos: [photo()], photoVersion: undefined }, id), status(400));
    await assert.rejects(saveCatalogProduct(owner, product([photo(owner, 4)])), status(400));
    const duplicated = photo();
    await assert.rejects(saveCatalogProduct(owner, product([duplicated, duplicated])), status(400));
    const count = await db.execute(sql`select count(*)::integer as n from ${productsTable}`);
    assert.ok(Number(count.rows[0].n) > 0);
  });
});
