import { Router, type IRouter } from "express";
import { db, productsTable, salesTable } from "@workspace/db";
import { and, eq } from "drizzle-orm";
import {
  CreateProductBody,
  DeleteProductParams,
  QuickSellProductParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/products", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const products = await db
    .select()
    .from(productsTable)
    .where(eq(productsTable.userId, req.user.id))
    .orderBy(productsTable.id);
  res.json(products.map((p) => ({
    id: p.id, name: p.name, price: parseFloat(p.price), stock: p.stock,
    minStock: p.minStock, costPrice: parseFloat(p.costPrice ?? "0"),
    category: p.category, sku: p.sku, imageUrl: p.imageUrl ?? null,
  })));
});

router.post("/products", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const body = CreateProductBody.parse(req.body);
  const [product] = await db
    .insert(productsTable)
    .values({ userId: req.user.id, name: body.name, price: String(body.price), stock: body.stock })
    .returning();
  res.status(201).json({ id: product.id, name: product.name, price: parseFloat(product.price), stock: product.stock });
});

router.delete("/products/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { id } = DeleteProductParams.parse({ id: parseInt(req.params.id) });
  await db.delete(productsTable).where(and(eq(productsTable.id, id), eq(productsTable.userId, req.user.id)));
  res.json({ success: true });
});

router.patch("/products/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { id } = DeleteProductParams.parse({ id: parseInt(req.params.id) });
  const body = CreateProductBody.parse(req.body);
  const [updated] = await db
    .update(productsTable)
    .set({ name: body.name, price: String(body.price), stock: body.stock })
    .where(and(eq(productsTable.id, id), eq(productsTable.userId, req.user.id)))
    .returning();
  if (!updated) { res.status(404).json({ error: "Produto não encontrado" }); return; }
  res.json({ id: updated.id, name: updated.name, price: parseFloat(updated.price), stock: updated.stock });
});

router.patch("/products/:id/extra", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  const { minStock, costPrice, category, sku, imageUrl } = req.body;
  const [updated] = await db.update(productsTable).set({
    minStock: minStock !== undefined ? parseInt(minStock) : undefined,
    costPrice: costPrice !== undefined ? String(parseFloat(costPrice)) : undefined,
    category: category ?? null,
    sku: sku ?? null,
    imageUrl: imageUrl !== undefined ? (imageUrl ?? null) : undefined,
  }).where(and(eq(productsTable.id, id), eq(productsTable.userId, req.user.id))).returning();
  if (!updated) { res.status(404).json({ error: "Produto não encontrado" }); return; }
  res.json({ id: updated.id, name: updated.name, price: parseFloat(updated.price), stock: updated.stock, minStock: updated.minStock, costPrice: parseFloat(updated.costPrice ?? "0"), category: updated.category, sku: updated.sku, imageUrl: updated.imageUrl ?? null });
});

router.post("/products/:id/sell", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  const uid = req.user.id;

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
