import { Router, type IRouter } from "express";
import { db, employeesTable } from "@workspace/db";
import { and, eq } from "drizzle-orm";

const router: IRouter = Router();

function fmt(e: typeof employeesTable.$inferSelect) {
  return {
    id: e.id,
    name: e.name,
    email: e.email,
    phone: e.phone,
    role: e.role,
    pin: e.pin,
    active: e.active,
    createdAt: e.createdAt.toISOString(),
  };
}

router.get("/employees", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const rows = await db.select().from(employeesTable).where(eq(employeesTable.userId, req.user.id));
  res.json(rows.map(fmt));
});

router.post("/employees", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { name, email, phone, role, pin } = req.body;
  if (!name) { res.status(400).json({ error: "Nome é obrigatório" }); return; }
  if (!role) { res.status(400).json({ error: "Cargo é obrigatório" }); return; }
  const [row] = await db.insert(employeesTable).values({
    userId: req.user.id,
    name,
    email: email || null,
    phone: phone || null,
    role,
    pin: pin || null,
    active: true,
  }).returning();
  res.status(201).json(fmt(row));
});

router.patch("/employees/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  const { name, email, phone, role, pin, active } = req.body;
  const [row] = await db.update(employeesTable).set({
    name,
    email: email || null,
    phone: phone || null,
    role,
    pin: pin || null,
    active: active !== undefined ? active : undefined,
  }).where(and(eq(employeesTable.id, id), eq(employeesTable.userId, req.user.id))).returning();
  if (!row) { res.status(404).json({ error: "Não encontrado" }); return; }
  res.json(fmt(row));
});

router.delete("/employees/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  await db.delete(employeesTable).where(and(eq(employeesTable.id, id), eq(employeesTable.userId, req.user.id)));
  res.json({ success: true });
});

export default router;
