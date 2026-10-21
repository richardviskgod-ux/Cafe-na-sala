import { requireAuth } from "../middlewares/requireAuth";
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

router.get("/documents", requireAuth, async (req, res) => {
  const rows = await db.select().from(documentsTable).where(eq(documentsTable.userId, req.dbUser.id)).orderBy(desc(documentsTable.createdAt));
  res.json(rows.map(fmt));
});

router.post("/documents", requireAuth, async (req, res) => {
  const { title, category, description, url, expiresAt, status, tags } = req.body;
  if (!title) { res.status(400).json({ error: "title é obrigatório" }); return; }
  const [row] = await db.insert(documentsTable).values({
    userId: req.dbUser.id, title, category: category || "Outro",
    description: description || null, url: url || null,
    expiresAt: expiresAt || null, status: status || "active", tags: tags || null,
  }).returning();
  res.status(201).json(fmt(row));
});

router.patch("/documents/:id", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const updates: any = {};
  ["title", "category", "description", "url", "expiresAt", "status", "tags"].forEach(f => {
    if (req.body[f] !== undefined) updates[f] = req.body[f] || null;
  });
  const [row] = await db.update(documentsTable).set(updates).where(and(eq(documentsTable.id, id), eq(documentsTable.userId, req.dbUser.id))).returning();
  if (!row) { res.status(404).json({ error: "Documento não encontrado" }); return; }
  res.json(fmt(row));
});

router.delete("/documents/:id", requireAuth, async (req, res) => {
  await db.delete(documentsTable).where(and(eq(documentsTable.id, parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id)), eq(documentsTable.userId, req.dbUser.id)));
  res.json({ success: true });
});

export default router;
