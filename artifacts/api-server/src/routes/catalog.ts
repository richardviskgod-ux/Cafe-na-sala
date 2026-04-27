import { Router, type IRouter } from "express";
import { db, productsTable, ordersTable } from "@workspace/db";
import { gt } from "drizzle-orm";

const router: IRouter = Router();

router.get("/catalog/products", async (_req, res) => {
  const products = await db
    .select()
    .from(productsTable)
    .where(gt(productsTable.stock, 0))
    .orderBy(productsTable.name);
  res.json(products.map(p => ({
    id: p.id,
    name: p.name,
    price: parseFloat(p.price),
    stock: p.stock,
  })));
});

router.post("/catalog/order", async (req, res) => {
  const { clientName, phone, device, problem, items, totalPrice } = req.body;
  if (!clientName || !device) {
    res.status(400).json({ error: "Nome e aparelho são obrigatórios" });
    return;
  }

  const itemList = Array.isArray(items) ? items : [];
  const service = itemList.map((i: { name: string; qty: number }) => `${i.name} x${i.qty}`).join(", ");
  const notes = phone ? `Tel: ${phone}` : null;

  const [order] = await db.insert(ordersTable).values({
    userId: "__catalog__",
    clientName,
    device,
    problem: problem?.trim() || "Pedido via catálogo",
    service,
    price: String(parseFloat(totalPrice ?? "0")),
    notes,
    status: "pendente",
  }).returning();

  res.status(201).json({ id: order.id, success: true });
});

export default router;
