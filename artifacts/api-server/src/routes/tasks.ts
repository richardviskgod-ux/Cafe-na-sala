import { Router, type IRouter } from "express";
import { db, tasksTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";

const router: IRouter = Router();

function fmt(t: typeof tasksTable.$inferSelect) {
  return {
    id: t.id,
    title: t.title,
    description: t.description,
    status: t.status,
    priority: t.priority,
    assignedTo: t.assignedTo,
    dueDate: t.dueDate,
    completed: t.completed,
    completedAt: t.completedAt?.toISOString() || null,
    createdAt: t.createdAt.toISOString(),
  };
}

router.get("/tasks", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const rows = await db.select().from(tasksTable)
    .where(eq(tasksTable.userId, req.user.id))
    .orderBy(desc(tasksTable.createdAt));
  res.json(rows.map(fmt));
});

router.post("/tasks", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { title, description, priority, assignedTo, dueDate } = req.body;
  if (!title) { res.status(400).json({ error: "título é obrigatório" }); return; }
  const [row] = await db.insert(tasksTable).values({
    userId: req.user.id, title, description: description || null,
    priority: priority || "medium", assignedTo: assignedTo || null, dueDate: dueDate || null,
  }).returning();
  res.status(201).json(fmt(row));
});

router.patch("/tasks/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  const { title, description, status, priority, assignedTo, dueDate, completed } = req.body;
  const [row] = await db.update(tasksTable).set({
    title, description, status,
    priority, assignedTo, dueDate,
    completed: completed !== undefined ? Boolean(completed) : undefined,
    completedAt: completed ? new Date() : undefined,
    updatedAt: new Date(),
  }).where(and(eq(tasksTable.id, id), eq(tasksTable.userId, req.user.id))).returning();
  if (!row) { res.status(404).json({ error: "Tarefa não encontrada" }); return; }
  res.json(fmt(row));
});

router.delete("/tasks/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  await db.delete(tasksTable).where(and(eq(tasksTable.id, id), eq(tasksTable.userId, req.user.id)));
  res.json({ success: true });
});

export default router;
