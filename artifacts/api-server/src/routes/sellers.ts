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

router.get("/sellers", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const rows = await db.select().from(sellersTable).where(eq(sellersTable.userId, req.user.id));
  res.json(rows.map(fmt));
});

router.post("/sellers", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { name, email, phone, commissionRate } = req.body;
  if (!name) { res.status(400).json({ error: "Nome é obrigatório" }); return; }
  const [row] = await db.insert(sellersTable).values({
    userId: req.user.id, name, email: email || null, phone: phone || null,
    commissionRate: String(parseFloat(commissionRate ?? "0")),
  }).returning();
  res.status(201).json(fmt(row));
});

router.patch("/sellers/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  const { name, email, phone, commissionRate } = req.body;
  const [row] = await db.update(sellersTable).set({
    name, email: email || null, phone: phone || null,
    commissionRate: commissionRate !== undefined ? String(parseFloat(commissionRate)) : undefined,
  }).where(and(eq(sellersTable.id, id), eq(sellersTable.userId, req.user.id))).returning();
  if (!row) { res.status(404).json({ error: "Não encontrado" }); return; }
  res.json(fmt(row));
});

router.delete("/sellers/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  await db.delete(sellersTable).where(and(eq(sellersTable.id, id), eq(sellersTable.userId, req.user.id)));
  res.json({ success: true });
});

export default router;
