import { requireAuth } from "../middlewares/requireAuth";
import { Router, type IRouter } from "express";
import { db, suppliersTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";

const router: IRouter = Router();

function fmt(s: typeof suppliersTable.$inferSelect) {
  return {
    id: s.id,
    name: s.name,
    cnpj: s.cnpj,
    email: s.email,
    phone: s.phone,
    contact: s.contact,
    address: s.address,
    city: s.city,
    state: s.state,
    category: s.category,
    paymentTerms: s.paymentTerms,
    website: s.website,
    notes: s.notes,
    active: s.active,
    totalOrders: parseFloat(s.totalOrders),
    lastOrderDate: s.lastOrderDate,
    createdAt: s.createdAt.toISOString(),
  };
}

router.get("/suppliers", requireAuth, async (req, res) => {
  const rows = await db.select().from(suppliersTable)
    .where(eq(suppliersTable.userId, req.dbUser.id))
    .orderBy(desc(suppliersTable.createdAt));
  res.json(rows.map(fmt));
});

router.post("/suppliers", requireAuth, async (req, res) => {
  const { name, cnpj, email, phone, contact, address, city, state, category, paymentTerms, website, notes } = req.body;
  if (!name) { res.status(400).json({ error: "Nome é obrigatório" }); return; }
  const [row] = await db.insert(suppliersTable).values({
    userId: req.dbUser.id, name, cnpj: cnpj || null, email: email || null, phone: phone || null,
    contact: contact || null, address: address || null, city: city || null, state: state || null,
    category: category || null, paymentTerms: paymentTerms || null, website: website || null,
    notes: notes || null,
  }).returning();
  res.status(201).json(fmt(row));
});

router.patch("/suppliers/:id", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const { name, cnpj, email, phone, contact, address, city, state, category, paymentTerms, website, notes, active } = req.body;
  const [row] = await db.update(suppliersTable).set({
    name, cnpj: cnpj || null, email: email || null, phone: phone || null,
    contact: contact || null, address: address || null, city: city || null, state: state || null,
    category: category || null, paymentTerms: paymentTerms || null, website: website || null,
    notes: notes || null, active, updatedAt: new Date(),
  }).where(and(eq(suppliersTable.id, id), eq(suppliersTable.userId, req.dbUser.id))).returning();
  if (!row) { res.status(404).json({ error: "Fornecedor não encontrado" }); return; }
  res.json(fmt(row));
});

router.delete("/suppliers/:id", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  await db.delete(suppliersTable).where(and(eq(suppliersTable.id, id), eq(suppliersTable.userId, req.dbUser.id)));
  res.json({ success: true });
});

export default router;
