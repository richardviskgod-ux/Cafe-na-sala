import { Router, type IRouter } from "express";
import { db, documentsTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";

const router: IRouter = Router();

function fmt(r: typeof documentsTable.$inferSelect) {
  return {
    id: r.id, title: r.title, category: r.category, description: r.description,
    url: r.url, expiresAt: r.expiresAt, status: r.status, tags: r.tags,
    createdAt: r.createdAt.toISOString(),
  };
}

router.get("/documents", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const rows = await db.select().from(documentsTable).where(eq(documentsTable.userId, req.user.id)).orderBy(desc(documentsTable.createdAt));
  res.json(rows.map(fmt));
});

router.post("/documents", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { title, category, description, url, expiresAt, status, tags } = req.body;
  if (!title) { res.status(400).json({ error: "title é obrigatório" }); return; }
  const [row] = await db.insert(documentsTable).values({
    userId: req.user.id, title, category: category || "Outro",
    description: description || null, url: url || null,
    expiresAt: expiresAt || null, status: status || "active", tags: tags || null,
  }).returning();
  res.status(201).json(fmt(row));
});

router.patch("/documents/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  const updates: any = {};
  ["title", "category", "description", "url", "expiresAt", "status", "tags"].forEach(f => {
    if (req.body[f] !== undefined) updates[f] = req.body[f] || null;
  });
  const [row] = await db.update(documentsTable).set(updates).where(and(eq(documentsTable.id, id), eq(documentsTable.userId, req.user.id))).returning();
  if (!row) { res.status(404).json({ error: "Documento não encontrado" }); return; }
  res.json(fmt(row));
});

router.delete("/documents/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  await db.delete(documentsTable).where(and(eq(documentsTable.id, parseInt(req.params.id)), eq(documentsTable.userId, req.user.id)));
  res.json({ success: true });
});

export default router;
