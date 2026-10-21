import { requireAuth } from "../middlewares/requireAuth";
import { Router, type IRouter } from "express";
import { db, checklistsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

const router: IRouter = Router();

interface ChecklistItem { id: string; text: string; done: boolean; }

function fmt(r: typeof checklistsTable.$inferSelect) {
  const items = (r.items as ChecklistItem[]) || [];
  return {
    id: r.id, title: r.title, description: r.description, category: r.category,
    items, completedCount: items.filter(i => i.done).length, totalCount: items.length,
    recurring: r.recurring, frequency: r.frequency, lastReset: r.lastReset,
    createdAt: r.createdAt.toISOString(),
  };
}

router.get("/checklists", requireAuth, async (req, res) => {
  const rows = await db.select().from(checklistsTable).where(eq(checklistsTable.userId, req.dbUser.id));
  res.json(rows.map(fmt));
});

router.post("/checklists", requireAuth, async (req, res) => {
  const { title, description, category, items, recurring, frequency } = req.body;
  if (!title || !items) { res.status(400).json({ error: "title e items são obrigatórios" }); return; }
  const [row] = await db.insert(checklistsTable).values({
    userId: req.dbUser.id, title, description: description || null, category: category || "Outro",
    items: items, recurring: recurring || false, frequency: frequency || "daily",
  }).returning();
  res.status(201).json(fmt(row));
});

// Toggle item
router.patch("/checklists/:id/items/:itemId", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const { itemId } = req.params;
  const { done } = req.body;
  const [checklist] = await db.select().from(checklistsTable).where(and(eq(checklistsTable.id, id), eq(checklistsTable.userId, req.dbUser.id)));
  if (!checklist) { res.status(404).json({ error: "Checklist não encontrado" }); return; }
  const items = ((checklist.items as ChecklistItem[]) || []).map(i => i.id === itemId ? { ...i, done } : i);
  const [row] = await db.update(checklistsTable).set({ items }).where(eq(checklistsTable.id, id)).returning();
  res.json(fmt(row));
});

// Reset checklist
router.post("/checklists/:id/reset", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const [checklist] = await db.select().from(checklistsTable).where(and(eq(checklistsTable.id, id), eq(checklistsTable.userId, req.dbUser.id)));
  if (!checklist) { res.status(404).json({ error: "Checklist não encontrado" }); return; }
  const items = ((checklist.items as ChecklistItem[]) || []).map(i => ({ ...i, done: false }));
  const today = new Date().toISOString().substring(0, 10);
  const [row] = await db.update(checklistsTable).set({ items, lastReset: today }).where(eq(checklistsTable.id, id)).returning();
  res.json(fmt(row));
});

router.delete("/checklists/:id", requireAuth, async (req, res) => {
  await db.delete(checklistsTable).where(and(eq(checklistsTable.id, parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id)), eq(checklistsTable.userId, req.dbUser.id)));
  res.json({ success: true });
});

export default router;
