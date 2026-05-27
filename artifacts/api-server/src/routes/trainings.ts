import { Router, type IRouter } from "express";
import { db, trainingsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

const router: IRouter = Router();

function fmt(r: typeof trainingsTable.$inferSelect) {
  return {
    id: r.id, title: r.title, description: r.description, category: r.category,
    durationMinutes: r.durationMinutes, mandatory: r.mandatory, status: r.status,
    completedBy: (r.completedBy as number[]) || [], totalEmployees: r.totalEmployees,
    link: r.link, createdAt: r.createdAt.toISOString(),
  };
}

router.get("/trainings", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const rows = await db.select().from(trainingsTable).where(eq(trainingsTable.userId, req.user.id));
  res.json(rows.map(fmt));
});

router.post("/trainings", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { title, description, category, durationMinutes, mandatory, status, completedBy, totalEmployees, link } = req.body;
  if (!title) { res.status(400).json({ error: "title é obrigatório" }); return; }
  const [row] = await db.insert(trainingsTable).values({
    userId: req.user.id, title, description: description || null, category: category || "Outro",
    durationMinutes: durationMinutes || 30, mandatory: mandatory || false, status: status || "active",
    completedBy: completedBy || [], totalEmployees: totalEmployees || 0, link: link || null,
  }).returning();
  res.status(201).json(fmt(row));
});

router.patch("/trainings/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  const updates: any = {};
  ["title", "description", "category", "durationMinutes", "mandatory", "status", "completedBy", "totalEmployees", "link"].forEach(f => {
    if (req.body[f] !== undefined) updates[f] = req.body[f];
  });
  const [row] = await db.update(trainingsTable).set(updates).where(and(eq(trainingsTable.id, id), eq(trainingsTable.userId, req.user.id))).returning();
  if (!row) { res.status(404).json({ error: "Treinamento não encontrado" }); return; }
  res.json(fmt(row));
});

// Mark employee as completed
router.post("/trainings/:id/complete", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  const { employeeId } = req.body;
  const [training] = await db.select().from(trainingsTable).where(and(eq(trainingsTable.id, id), eq(trainingsTable.userId, req.user.id)));
  if (!training) { res.status(404).json({ error: "Treinamento não encontrado" }); return; }
  const completedBy = ((training.completedBy as number[]) || []);
  if (!completedBy.includes(employeeId)) completedBy.push(employeeId);
  const [row] = await db.update(trainingsTable).set({ completedBy }).where(eq(trainingsTable.id, id)).returning();
  res.json(fmt(row));
});

router.delete("/trainings/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  await db.delete(trainingsTable).where(and(eq(trainingsTable.id, parseInt(req.params.id)), eq(trainingsTable.userId, req.user.id)));
  res.json({ success: true });
});

export default router;
