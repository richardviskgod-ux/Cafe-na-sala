import { Router, type IRouter } from "express";
import { db, internalNotesTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";

const router: IRouter = Router();

function fmt(n: typeof internalNotesTable.$inferSelect) {
  return {
    id: n.id,
    title: n.title,
    content: n.content,
    color: n.color,
    pinned: n.pinned,
    tags: n.tags ? n.tags.split(",").filter(Boolean) : [],
    createdAt: n.createdAt.toISOString(),
    updatedAt: n.updatedAt.toISOString(),
  };
}

router.get("/internal-notes", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const rows = await db.select().from(internalNotesTable)
    .where(eq(internalNotesTable.userId, req.user.id))
    .orderBy(desc(internalNotesTable.pinned), desc(internalNotesTable.updatedAt));
  res.json(rows.map(fmt));
});

router.post("/internal-notes", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { title, content, color, pinned, tags } = req.body;
  if (!title || !content) { res.status(400).json({ error: "title e content são obrigatórios" }); return; }
  const [row] = await db.insert(internalNotesTable).values({
    userId: req.user.id, title, content, color: color || "yellow",
    pinned: !!pinned, tags: Array.isArray(tags) ? tags.join(",") : (tags || null),
  }).returning();
  res.status(201).json(fmt(row));
});

router.patch("/internal-notes/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  const { title, content, color, pinned, tags } = req.body;
  const [row] = await db.update(internalNotesTable).set({
    title, content, color, pinned,
    tags: Array.isArray(tags) ? tags.join(",") : (tags || null),
    updatedAt: new Date(),
  }).where(and(eq(internalNotesTable.id, id), eq(internalNotesTable.userId, req.user.id))).returning();
  if (!row) { res.status(404).json({ error: "Nota não encontrada" }); return; }
  res.json(fmt(row));
});

router.delete("/internal-notes/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  await db.delete(internalNotesTable).where(and(eq(internalNotesTable.id, id), eq(internalNotesTable.userId, req.user.id)));
  res.json({ success: true });
});

export default router;
