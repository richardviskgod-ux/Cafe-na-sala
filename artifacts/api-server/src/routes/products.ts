import { requireAuth } from "../middlewares/requireAuth";
import { Router, type IRouter } from "express";
import { db, productsTable, tracePartsTable } from "@workspace/db";
import { quickSale } from "../lib/financial-operations";
import { financialHandler, financialId } from "../lib/financial-http";
import { and, eq } from "drizzle-orm";
import { ZodError } from "zod/v4";
import { ProductError, readProducts, readProductPhotos, saveCatalogProduct } from "../lib/product-catalog";
import {
  CreateProductBody,
  DeleteProductParams,
  QuickSellProductParams,
  SaveProductDetailsBody,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/products", requireAuth, async (req, res) => {
  res.json(await readProducts(req.dbUser.id));
});

router.post("/products", requireAuth, async (req, res) => {
  try {
    const id = await saveCatalogProduct(req.dbUser.id, CreateProductBody.parse(req.body));
    res.status(201).json((await readProducts(req.dbUser.id, id))[0]);
  } catch (error) { respondProductError(error, res); }
});

router.get("/products/:id", requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) { res.status(400).json({ error: "Produto inválido" }); return; }
  const [p] = await readProducts(req.dbUser.id, id);
  if (!p) { res.status(404).json({ error: "Produto não encontrado" }); return; }
  res.json(p);
});

router.get("/products/:id/photos", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) throw new ProductError(400, "Produto inválido");
    res.json(await readProductPhotos(req.dbUser.id, id));
  } catch (error) { respondProductError(error, res); }
});

function respondProductError(error: unknown, res: import("express").Response) {
  if (error instanceof ProductError) { res.status(error.status).json({ error: error.message }); return; }
  if (error instanceof ZodError) { res.status(400).json({ error: "Confira os dados informados", details: error.issues }); return; }
  throw error;
}

router.delete("/products/:id", requireAuth, async (req, res) => {
  const { id } = DeleteProductParams.parse({ id: parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id) });
  const [traced] = await db.select({ id: tracePartsTable.id }).from(tracePartsTable).where(and(eq(tracePartsTable.productId, id), eq(tracePartsTable.userId, req.dbUser.id)));
  if (traced) { res.status(409).json({ error: "Peça vinculada à rastreabilidade. Preserve seu cadastro e histórico." }); return; }
  await db.delete(productsTable).where(and(eq(productsTable.id, id), eq(productsTable.userId, req.dbUser.id)));
  res.json({ success: true });
});

router.patch("/products/:id", requireAuth, async (req, res) => {
  try {
    const { id } = DeleteProductParams.parse({ id: Number(req.params.id) });
    if (id < 1) throw new ProductError(400, "Produto inválido");
    await saveCatalogProduct(req.dbUser.id, SaveProductDetailsBody.parse(req.body), id);
    res.json((await readProducts(req.dbUser.id, id))[0]);
  } catch (error) { respondProductError(error, res); }
});

router.patch("/products/:id/extra", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const { minStock, costPrice, category, sku, imageUrl } = req.body;
  const [traced] = await db.select({ id: tracePartsTable.id }).from(tracePartsTable).where(and(eq(tracePartsTable.productId, id), eq(tracePartsTable.userId, req.dbUser.id)));
  if (traced) { res.status(409).json({ error: "Gerencie os dados desta peça pela Rastreabilidade para manter a auditoria e o código interno consistentes." }); return; }
  const [updated] = await db.update(productsTable).set({
    minStock: minStock !== undefined ? parseInt(minStock) : undefined,
    costPrice: costPrice !== undefined ? String(parseFloat(costPrice)) : undefined,
    category: category ?? null,
    sku: sku ?? null,
    imageUrl: imageUrl !== undefined ? (imageUrl ?? null) : undefined,
  }).where(and(eq(productsTable.id, id), eq(productsTable.userId, req.dbUser.id))).returning();
  if (!updated) { res.status(404).json({ error: "Produto não encontrado" }); return; }
  res.json({ id: updated.id, name: updated.name, price: parseFloat(updated.price), stock: updated.stock, minStock: updated.minStock, costPrice: parseFloat(updated.costPrice ?? "0"), category: updated.category, sku: updated.sku, imageUrl: updated.imageUrl ?? null });
});

router.post("/products/:id/sell", requireAuth, financialHandler(async (req, res) => {
  const requestId = req.get("Idempotency-Key");
  if (requestId !== undefined && (requestId.length < 1 || requestId.length > 100)) {
    res.status(400).json({ error: "Identificação da venda inválida" }); return;
  }
  const { product } = await quickSale(req.dbUser.id, financialId(req.params.id), requestId);
  res.json({ id: product.id, name: product.name, price: Number(product.price), stock: product.stock });
}));

export default router;
