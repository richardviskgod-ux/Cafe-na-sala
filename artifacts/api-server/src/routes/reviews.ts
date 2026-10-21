import { requireAuth } from "../middlewares/requireAuth";
import { Router, type IRouter } from "express";
import { db, reviewsTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";

const router: IRouter = Router();

function fmt(r: typeof reviewsTable.$inferSelect) {
  return {
    id: r.id, clientId: r.clientId, clientName: r.clientName, rating: r.rating,
    comment: r.comment, category: r.category, source: r.source,
    responded: r.responded, responseText: r.responseText, createdAt: r.createdAt.toISOString(),
  };
}

router.get("/reviews", requireAuth, async (req, res) => {
  const rows = await db.select().from(reviewsTable).where(eq(reviewsTable.userId, req.dbUser.id)).orderBy(desc(reviewsTable.createdAt));
  res.json(rows.map(fmt));
});

router.post("/reviews", requireAuth, async (req, res) => {
  const { clientId, clientName, rating, comment, category, source, responded, responseText } = req.body;
  if (!clientName) { res.status(400).json({ error: "clientName é obrigatório" }); return; }
  const [row] = await db.insert(reviewsTable).values({
    userId: req.dbUser.id, clientId: clientId || null, clientName, rating: rating || 5,
    comment: comment || null, category: category || "Geral", source: source || "Presencial",
    responded: responded || false, responseText: responseText || null,
  }).returning();
  res.status(201).json(fmt(row));
});

router.post("/reviews/:id/respond", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const { responseText } = req.body;
  const [row] = await db.update(reviewsTable).set({ responded: true, responseText }).where(and(eq(reviewsTable.id, id), eq(reviewsTable.userId, req.dbUser.id))).returning();
  if (!row) { res.status(404).json({ error: "Avaliação não encontrada" }); return; }
  res.json(fmt(row));
});

router.delete("/reviews/:id", requireAuth, async (req, res) => {
  await db.delete(reviewsTable).where(and(eq(reviewsTable.id, parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id)), eq(reviewsTable.userId, req.dbUser.id)));
  res.json({ success: true });
});

export default router;
