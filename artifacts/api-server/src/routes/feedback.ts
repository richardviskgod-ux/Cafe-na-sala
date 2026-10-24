import { requireAuth } from "../middlewares/requireAuth";
import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { feedbackTable } from "@workspace/db/schema";
import { eq, desc } from "drizzle-orm";

const router: IRouter = Router();

router.post("/feedback", requireAuth, async (req, res) => {
  const { rating, message, category } = req.body;
  if (!rating || !message) { res.status(400).json({ error: "rating e message obrigatórios" }); return; }
  const [fb] = await db.insert(feedbackTable).values({
    userId: req.dbUser.id,
    rating: Number(rating),
    message: String(message),
    category: String(category || "geral"),
  }).returning();
  res.json(fb);
});

router.get("/feedback", requireAuth, async (req, res) => {
  const list = await db.select().from(feedbackTable).where(eq(feedbackTable.userId, req.dbUser.id)).orderBy(desc(feedbackTable.createdAt)).limit(50);
  res.json(list);
});

export default router;
