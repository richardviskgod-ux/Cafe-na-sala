import { db, productsTable, productImagesTable, tracePartsTable, auditLogsTable } from "@workspace/db";
import { and, eq, getTableColumns, sql } from "drizzle-orm";
import { isOwnedPhotoPath } from "./product-photo-path";

type ProductRow = typeof productsTable.$inferSelect;
type Photo = { objectPath: string; zoom: number };
export type ProductChanges = {
  name?: string; price?: number; stock?: number; minStock?: number; costPrice?: number;
  category?: string | null; sku?: string | null; photos?: Photo[]; photoVersion?: number;
};

export class ProductError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

// The database PK is persistent and globally unique. Do not allocate a new serial
// when viewing/printing, or confuse this catalog identifier with a unit serial.
export const catalogSerial = (id: number) => `YUKI-P-${String(id).padStart(8, "0")}`;

// Keep correlation explicitly qualified: Drizzle's single-table projection
// otherwise strips qualifications inside nested SQL, binding id to the inner row.
const outerProductId = sql.raw('"products"."id"');
const selection = {
  ...getTableColumns(productsTable),
  photoCount: sql<number>`(select count(*)::integer from ${productImagesTable} where ${productImagesTable.productId} = ${outerProductId})`,
  imageZoom: sql<number>`coalesce((select ${productImagesTable.zoom} from ${productImagesTable} where ${productImagesTable.productId} = ${outerProductId} order by ${productImagesTable.position} limit 1), 1)::float8`,
  isTracked: sql<boolean>`exists(select 1 from ${tracePartsTable} where ${tracePartsTable.productId} = ${outerProductId})`,
};

export function formatProduct(p: ProductRow & { photoCount?: number; imageZoom?: number; isTracked?: boolean }) {
  return {
    id: p.id, name: p.name, price: Number(p.price), stock: p.stock,
    minStock: p.minStock, costPrice: Number(p.costPrice ?? 0),
    category: p.category, sku: p.sku, imageUrl: p.imageUrl,
    serialNumber: catalogSerial(p.id), imageZoom: p.imageZoom ?? 1,
    photoCount: p.photoCount || (p.imageUrl ? 1 : 0), photoVersion: p.photoVersion,
    isTracked: p.isTracked ?? false,
  };
}

export async function readProducts(owner: string, id?: number) {
  const rows = await db.select(selection).from(productsTable).where(and(
    eq(productsTable.userId, owner), id === undefined ? undefined : eq(productsTable.id, id),
  )).orderBy(productsTable.id);
  return rows.map(formatProduct);
}

export async function readProductPhotos(owner: string, id: number) {
  const [p] = await db.select().from(productsTable)
    .where(and(eq(productsTable.userId, owner), eq(productsTable.id, id)));
  if (!p) throw new ProductError(404, "Produto não encontrado");
  const rows = await db.select({ objectPath: productImagesTable.objectPath, zoom: productImagesTable.zoom })
    .from(productImagesTable).where(eq(productImagesTable.productId, id)).orderBy(productImagesTable.position);
  return { photoVersion: p.photoVersion, photos: rows.length ? rows : p.imageUrl ? [{ objectPath: p.imageUrl, zoom: 1 }] : [] };
}

function validateChanges(body: ProductChanges) {
  for (const value of [body.price, body.costPrice]) {
    if (value !== undefined && (!Number.isFinite(value) || value < 0 || value > 99999999.99))
      throw new ProductError(400, "Preço/custo inválido");
  }
  for (const value of [body.stock, body.minStock]) {
    if (value !== undefined && (!Number.isSafeInteger(value) || value < 0 || value > 2147483647))
      throw new ProductError(400, "Quantidade inválida");
  }
  if (body.photos) {
    if (new Set(body.photos.map(p => p.objectPath)).size !== body.photos.length)
      throw new ProductError(400, "Uma mesma imagem não pode aparecer duas vezes na galeria");
    if (body.photos.some(p => !Number.isFinite(p.zoom) || p.zoom < 0.5 || p.zoom > 3 || !p.objectPath))
      throw new ProductError(400, "Enquadramento de foto inválido");
  }
}

export async function saveCatalogProduct(owner: string, body: ProductChanges, id?: number) {
  if (body.name !== undefined) {
    body = { ...body, name: body.name.trim() };
    if (!body.name) throw new ProductError(400, "Informe o nome do produto");
  }
  validateChanges(body);
  return db.transaction(async tx => {
    // Same lock order as financial/trace operations: owner, then product row.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${owner}, 14821))`);
    let before: ProductRow | undefined;
    if (id !== undefined) {
      [before] = await tx.select().from(productsTable)
        .where(and(eq(productsTable.id, id), eq(productsTable.userId, owner))).for("update");
      if (!before) throw new ProductError(404, "Produto não encontrado");
      const [tracked] = await tx.select({ id: tracePartsTable.id }).from(tracePartsTable)
        .where(eq(tracePartsTable.productId, id));
      if (tracked && Object.keys(body).some(k => k !== "photos" && k !== "photoVersion"))
        throw new ProductError(409, "Edite os dados e estoque desta peça pela Rastreabilidade. Aqui você pode ajustar somente as fotos.");
      if (body.photos !== undefined && body.photoVersion === undefined)
        throw new ProductError(400, "Informe a versão da galeria antes de salvar");
      if (body.photos !== undefined && body.photoVersion !== before.photoVersion)
        throw new ProductError(409, "As fotos foram alteradas em outra sessão. Seu rascunho foi preservado; reabra o produto para comparar antes de salvar.");
    } else if (body.name === undefined || body.price === undefined || body.stock === undefined) {
      throw new ProductError(400, "Informe nome, preço e estoque");
    }
    if (body.photos !== undefined) {
      const existing = before ? await tx.select({ path: productImagesTable.objectPath }).from(productImagesTable)
        .where(eq(productImagesTable.productId, before.id)) : [];
      const preserved = new Set([...existing.map(p => p.path), ...(before?.imageUrl ? [before.imageUrl] : [])]);
      if (body.photos.some(p => !isOwnedPhotoPath(owner, p.objectPath) && !preserved.has(p.objectPath)))
        throw new ProductError(403, "A foto não pertence aos uploads deste cadastro");
    }
    const fields = {
      ...(body.name !== undefined ? { name: body.name } : {}),
      ...(body.price !== undefined ? { price: String(body.price) } : {}),
      ...(body.stock !== undefined ? { stock: body.stock } : {}),
      ...(body.minStock !== undefined ? { minStock: body.minStock } : {}),
      ...(body.costPrice !== undefined ? { costPrice: String(body.costPrice) } : {}),
      ...(body.category !== undefined ? { category: body.category } : {}),
      ...(body.sku !== undefined ? { sku: body.sku } : {}),
      ...(body.photos !== undefined ? { imageUrl: body.photos[0]?.objectPath ?? null, photoVersion: (before?.photoVersion ?? 0) + 1 } : {}),
    };
    let saved: ProductRow;
    if (before) {
      // Empty/unknown-field updates cannot change server-owned identifiers.
      if (!Object.keys(fields).length) throw new ProductError(400, "Nenhuma alteração informada");
      [saved] = await tx.update(productsTable).set(fields).where(eq(productsTable.id, before.id)).returning();
    } else {
      [saved] = await tx.insert(productsTable).values({
        userId: owner, name: body.name!, price: String(body.price!), stock: body.stock!, ...fields,
      }).returning();
    }
    if (body.photos !== undefined) {
      await tx.delete(productImagesTable).where(eq(productImagesTable.productId, saved.id));
      if (body.photos.length) await tx.insert(productImagesTable).values(body.photos.map((p, position) => ({
        productId: saved.id, objectPath: p.objectPath, zoom: p.zoom, position,
      })));
    }
    await tx.insert(auditLogsTable).values({
      userId: owner, action: before ? "PRODUCT_UPDATED" : "PRODUCT_CREATED", entity: "product",
      entityId: String(saved.id), description: before ? "Cadastro/fotos do produto atualizados" : "Produto cadastrado",
      details: { serialNumber: catalogSerial(saved.id), fields: Object.keys(fields), photoCount: body.photos?.length },
    });
    return saved.id;
  });
}
