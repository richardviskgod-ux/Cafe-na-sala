import { requireAuth } from "../middlewares/requireAuth";
import { Router, type IRouter } from "express";
import { db, sellersTable } from "@workspace/db";
import { and, eq } from "drizzle-orm";

const router: IRouter = Router();

function fmt(s: typeof sellersTable.$inferSelect) {
  return {
    id: s.id,
    name: s.name,
    email: s.email,
    phone: s.phone,
    commissionRate: parseFloat(s.commissionRate),
    createdAt: s.createdAt.toISOString(),
  };
}

router.get("/sellers", requireAuth, async (req, res) => {
  const rows = await db.select().from(sellersTable).where(eq(sellersTable.userId, req.dbUser.id));
  res.json(rows.map(fmt));
});

router.post("/sellers", requireAuth, async (req, res) => {
  const { name, email, phone, commissionRate } = req.body;
  if (!name) { res.status(400).json({ error: "Nome é obrigatório" }); return; }
  const [row] = await db.insert(sellersTable).values({
    userId: req.dbUser.id, name, email: email || null, phone: phone || null,
    commissionRate: String(parseFloat(commissionRate ?? "0")),
  }).returning();
  res.status(201).json(fmt(row));
});

router.patch("/sellers/:id", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const { name, email, phone, commissionRate } = req.body;
  const [row] = await db.update(sellersTable).set({
    name, email: email || null, phone: phone || null,
    commissionRate: commissionRate !== undefined ? String(parseFloat(commissionRate)) : undefined,
  }).where(and(eq(sellersTable.id, id), eq(sellersTable.userId, req.dbUser.id))).returning();
  if (!row) { res.status(404).json({ error: "Não encontrado" }); return; }
  res.json(fmt(row));
});

router.delete("/sellers/:id", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  await db.delete(sellersTable).where(and(eq(sellersTable.id, id), eq(sellersTable.userId, req.dbUser.id)));
  res.json({ success: true });
});

export default router;
