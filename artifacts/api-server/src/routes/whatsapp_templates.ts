import { Router, type IRouter } from "express";
import { db, whatsappTemplatesTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";

const router: IRouter = Router();

function fmt(t: typeof whatsappTemplatesTable.$inferSelect) {
  return {
    id: t.id, name: t.name, category: t.category, message: t.message,
    variables: JSON.parse(t.variables || "[]"), usageCount: t.usageCount,
    createdAt: t.createdAt.toISOString(),
  };
}

router.get("/whatsapp-templates", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const rows = await db.select().from(whatsappTemplatesTable)
    .where(eq(whatsappTemplatesTable.userId, req.user.id)).orderBy(desc(whatsappTemplatesTable.createdAt));
  res.json(rows.map(fmt));
});

router.post("/whatsapp-templates", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { name, category, message } = req.body;
  if (!name || !message) { res.status(400).json({ error: "name e message são obrigatórios" }); return; }
  const vars = Array.from(message.matchAll(/\{\{(\w+)\}\}/g)).map((m: any) => m[1]);
  const [row] = await db.insert(whatsappTemplatesTable).values({
    userId: req.user.id, name, category: category || "general", message,
    variables: JSON.stringify([...new Set(vars)]),
  }).returning();
  res.status(201).json(fmt(row));
});

router.patch("/whatsapp-templates/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  const { name, category, message } = req.body;
  const vars = message ? Array.from(message.matchAll(/\{\{(\w+)\}\}/g)).map((m: any) => m[1]) : undefined;
  const [row] = await db.update(whatsappTemplatesTable).set({
    name, category, message, variables: vars ? JSON.stringify([...new Set(vars)]) : undefined,
    updatedAt: new Date(),
  }).where(and(eq(whatsappTemplatesTable.id, id), eq(whatsappTemplatesTable.userId, req.user.id))).returning();
  if (!row) { res.status(404).json({ error: "Template não encontrado" }); return; }
  res.json(fmt(row));
});

router.delete("/whatsapp-templates/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  await db.delete(whatsappTemplatesTable).where(and(eq(whatsappTemplatesTable.id, id), eq(whatsappTemplatesTable.userId, req.user.id)));
  res.json({ success: true });
});

export default router;
