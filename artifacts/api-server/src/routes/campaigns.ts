import { requireAuth } from "../middlewares/requireAuth";
import { Router, type IRouter } from "express";
import { db, campaignsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { logAudit } from "../lib/audit";

const router: IRouter = Router();

function fmt(c: typeof campaignsTable.$inferSelect) {
  return {
    id: c.id,
    title: c.title,
    type: c.type,
    message: c.message,
    targetSegment: c.targetSegment,
    status: c.status,
    sentCount: c.sentCount,
    createdAt: c.createdAt.toISOString(),
  };
}

router.get("/campaigns", requireAuth, async (req, res) => {
  const rows = await db.select().from(campaignsTable)
    .where(eq(campaignsTable.userId, req.dbUser.id))
    .orderBy(campaignsTable.createdAt);
  res.json(rows.map(fmt).reverse());
});

router.post("/campaigns", requireAuth, async (req, res) => {
  const { title, type, message, targetSegment } = req.body;
  if (!title || !message) { res.status(400).json({ error: "title e message são obrigatórios" }); return; }
  const [row] = await db.insert(campaignsTable).values({
    userId: req.dbUser.id, title, type: type || "promo",
    message, targetSegment: targetSegment || "all", status: "draft", sentCount: 0,
  }).returning();
  await logAudit({ userId: req.dbUser.id, action: "CAMPAIGN_CREATED", entity: "campaigns", entityId: row.id, description: `Campanha criada: ${title}`, details: { title, type, targetSegment } });
  res.status(201).json(fmt(row));
});

router.post("/campaigns/:id/send", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const [campaign] = await db.select().from(campaignsTable)
    .where(and(eq(campaignsTable.id, id), eq(campaignsTable.userId, req.dbUser.id)));
  if (!campaign) { res.status(404).json({ error: "Campanha não encontrada" }); return; }

  // No provider configured. Never mark an unsent campaign as delivered.
  res.status(503).json({ error: "Envio indisponível: conecte o WhatsApp Business oficial e valide o consentimento dos contatos. Nenhuma mensagem foi enviada." });
});

router.delete("/campaigns/:id", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  await db.delete(campaignsTable).where(and(eq(campaignsTable.id, id), eq(campaignsTable.userId, req.dbUser.id)));
  res.json({ success: true });
});

export default router;
