import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { feedbackTable } from "@workspace/db/schema";
import { eq, desc } from "drizzle-orm";

const router: IRouter = Router();

router.post("/feedback", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { rating, message, category } = req.body;
  if (!rating || !message) { res.status(400).json({ error: "rating e message obrigatórios" }); return; }
  const [fb] = await db.insert(feedbackTable).values({
    userId: req.user.id,
    rating: Number(rating),
    message: String(message),
    category: String(category || "geral"),
  }).returning();
  res.json(fb);
});

router.get("/feedback", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const list = await db.select().from(feedbackTable).orderBy(desc(feedbackTable.createdAt)).limit(50);
  res.json(list);
});

export default router;
