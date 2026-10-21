import { requireAuth } from "../middlewares/requireAuth";
import { Router, type IRouter } from "express";
import { db, productsTable, salesTable } from "@workspace/db";
import { and, eq } from "drizzle-orm";
import {
  CreateProductBody,
  DeleteProductParams,
  QuickSellProductParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/products", requireAuth, async (req, res) => {
  const products = await db
    .select()
    .from(productsTable)
    .where(eq(productsTable.userId, req.dbUser.id))
    .orderBy(productsTable.id);
  res.json(products.map((p) => ({
    id: p.id, name: p.name, price: parseFloat(p.price), stock: p.stock,
    minStock: p.minStock, costPrice: parseFloat(p.costPrice ?? "0"),
    category: p.category, sku: p.sku, imageUrl: p.imageUrl ?? null,
  })));
});

router.post("/products", requireAuth, async (req, res) => {
  const body = CreateProductBody.parse(req.body);
  const [product] = await db
    .insert(productsTable)
    .values({ userId: req.dbUser.id, name: body.name, price: String(body.price), stock: body.stock })
    .returning();
  res.status(201).json({ id: product.id, name: product.name, price: parseFloat(product.price), stock: product.stock });
});

router.delete("/products/:id", requireAuth, async (req, res) => {
  const { id } = DeleteProductParams.parse({ id: parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id) });
  await db.delete(productsTable).where(and(eq(productsTable.id, id), eq(productsTable.userId, req.dbUser.id)));
  res.json({ success: true });
});

router.patch("/products/:id", requireAuth, async (req, res) => {
  const { id } = DeleteProductParams.parse({ id: parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id) });
  const body = CreateProductBody.parse(req.body);
  const [updated] = await db
    .update(productsTable)
    .set({ name: body.name, price: String(body.price), stock: body.stock })
    .where(and(eq(productsTable.id, id), eq(productsTable.userId, req.dbUser.id)))
    .returning();
  if (!updated) { res.status(404).json({ error: "Produto não encontrado" }); return; }
  res.json({ id: updated.id, name: updated.name, price: parseFloat(updated.price), stock: updated.stock });
});

router.patch("/products/:id/extra", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const { minStock, costPrice, category, sku, imageUrl } = req.body;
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

router.post("/products/:id/sell", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const uid = req.dbUser.id;

  const [product] = await db
    .select()
    .from(productsTable)
    .where(and(eq(productsTable.id, id), eq(productsTable.userId, uid)));

  if (!product) { res.status(404).json({ error: "Produto não encontrado" }); return; }
  if (product.stock <= 0) { res.status(400).json({ error: "Produto sem estoque" }); return; }

  const [updated] = await db
    .update(productsTable)
    .set({ stock: product.stock - 1 })
    .where(and(eq(productsTable.id, id), eq(productsTable.userId, uid)))
    .returning();

  const price = parseFloat(updated.price);

  await db.insert(salesTable).values({
    userId: uid,
    clientName: "Venda rápida",
    productName: updated.name,
    paymentMethod: "Dinheiro",
    quantity: 1,
    installments: 1,
    totalValue: String(price),
    installmentValue: String(price),
  });

  res.json({ id: updated.id, name: updated.name, price, stock: updated.stock });
});

export default router;
