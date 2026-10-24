import { requireAuth } from "../middlewares/requireAuth";
import { Router, type IRouter } from "express";
import { db, clientsTable, cashFlowTable } from "@workspace/db";
import { and, eq } from "drizzle-orm";
import { validDocument } from "../lib/brazilian-document";
import {
  CreateClientBody,
  DeleteClientParams,
  RegisterPurchaseParams,
  RegisterPurchaseBody,
  RegisterPaymentParams,
  RegisterPaymentBody,
} from "@workspace/api-zod";

const router: IRouter = Router();

function formatClient(c: typeof clientsTable.$inferSelect) {
  return {
    id: c.id,
    name: c.name,
    cpf: c.cpf,
    phone: c.phone,
    birthday: c.birthday ?? null,
    code: c.code,
    totalPurchases: parseFloat(c.totalPurchases),
    totalPaid: parseFloat(c.totalPaid),
    balance: parseFloat(c.balance),
    cashbackBalance: parseFloat(c.cashbackBalance ?? "0"),
  };
}

router.get("/clients", requireAuth, async (req, res) => {
  const clients = await db
    .select()
    .from(clientsTable)
    .where(eq(clientsTable.userId, req.dbUser.id))
    .orderBy(clientsTable.id);
  res.json(clients.map(formatClient));
});

router.post("/clients", requireAuth, async (req, res) => {
  const parsed = CreateClientBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Dados de cliente inválidos" }); return; }
  const body = { ...parsed.data, cpf: parsed.data.cpf.toUpperCase().replace(/[^0-9A-Z]/g, "") };
  if (!validDocument(body.cpf)) { res.status(400).json({ error: "CPF ou CNPJ inválido. Confira os dígitos verificadores." }); return; }

  const [existing] = await db
    .select()
    .from(clientsTable)
    .where(and(eq(clientsTable.cpf, body.cpf), eq(clientsTable.userId, req.dbUser.id)));

  if (existing) {
    const addAmount = body.initialPurchase ?? 0;
    const newTotal = parseFloat(existing.totalPurchases) + addAmount;
    const newBalance = newTotal - parseFloat(existing.totalPaid);
    const [updated] = await db
      .update(clientsTable)
      .set({ name: body.name, phone: body.phone, birthday: body.birthday ?? null, totalPurchases: String(newTotal), balance: String(newBalance) })
      .where(and(eq(clientsTable.cpf, body.cpf), eq(clientsTable.userId, req.dbUser.id)))
      .returning();
    res.status(200).json(formatClient(updated));
    return;
  }

  const code = Math.floor(1000 + Math.random() * 9000);
  const initialPurchase = body.initialPurchase ?? 0;
  const [client] = await db
    .insert(clientsTable)
    .values({ userId: req.dbUser.id, name: body.name, cpf: body.cpf, phone: body.phone, birthday: body.birthday ?? null, code, totalPurchases: String(initialPurchase), totalPaid: "0", balance: String(initialPurchase) })
    .returning();
  res.status(201).json(formatClient(client));
});

router.delete("/clients/:id", requireAuth, async (req, res) => {
  const { id } = DeleteClientParams.parse({ id: parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id) });
  await db.delete(clientsTable).where(and(eq(clientsTable.id, id), eq(clientsTable.userId, req.dbUser.id)));
  res.json({ success: true });
});

router.post("/clients/:id/purchase", requireAuth, async (req, res) => {
  const { id } = RegisterPurchaseParams.parse({ id: parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id) });
  const { amount } = RegisterPurchaseBody.parse(req.body);
  const [client] = await db.select().from(clientsTable).where(and(eq(clientsTable.id, id), eq(clientsTable.userId, req.dbUser.id)));
  if (!client) { res.status(404).json({ error: "Client not found" }); return; }
  const newTotal = parseFloat(client.totalPurchases) + amount;
  const newBalance = newTotal - parseFloat(client.totalPaid);
  const [updated] = await db
    .update(clientsTable)
    .set({ totalPurchases: String(newTotal), balance: String(newBalance) })
    .where(and(eq(clientsTable.id, id), eq(clientsTable.userId, req.dbUser.id)))
    .returning();
  res.json(formatClient(updated));
});

router.post("/clients/:id/payment", requireAuth, async (req, res) => {
  const { id } = RegisterPaymentParams.parse({ id: parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id) });
  const { amount } = RegisterPaymentBody.parse(req.body);
  const [client] = await db.select().from(clientsTable).where(and(eq(clientsTable.id, id), eq(clientsTable.userId, req.dbUser.id)));
  if (!client) { res.status(404).json({ error: "Client not found" }); return; }
  const newPaid = parseFloat(client.totalPaid) + amount;
  const newBalance = parseFloat(client.totalPurchases) - newPaid;
  const [updated] = await db
    .update(clientsTable)
    .set({ totalPaid: String(newPaid), balance: String(newBalance) })
    .where(and(eq(clientsTable.id, id), eq(clientsTable.userId, req.dbUser.id)))
    .returning();

  await db.insert(cashFlowTable).values({
    userId: req.dbUser.id,
    type: "income",
    amount: String(amount),
    description: `Pagamento de dívida: ${client.name}`,
    paymentMethod: "Dinheiro",
    category: "Clientes",
  });

  res.json(formatClient(updated));
});

router.patch("/clients/:id/cashback", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const { delta } = req.body;
  if (delta === undefined || isNaN(parseFloat(delta))) {
    res.status(400).json({ error: "delta is required" }); return;
  }
  const [client] = await db.select().from(clientsTable)
    .where(and(eq(clientsTable.id, id), eq(clientsTable.userId, req.dbUser.id)));
  if (!client) { res.status(404).json({ error: "Client not found" }); return; }
  const current = parseFloat(client.cashbackBalance ?? "0");
  const newBalance = Math.max(0, current + parseFloat(delta));
  const [updated] = await db.update(clientsTable)
    .set({ cashbackBalance: String(newBalance) })
    .where(and(eq(clientsTable.id, id), eq(clientsTable.userId, req.dbUser.id)))
    .returning();
  res.json(formatClient(updated));
});

export default router;
