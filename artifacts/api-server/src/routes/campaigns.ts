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

router.get("/campaigns", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const rows = await db.select().from(campaignsTable)
    .where(eq(campaignsTable.userId, req.user.id))
    .orderBy(campaignsTable.createdAt);
  res.json(rows.map(fmt).reverse());
});

router.post("/campaigns", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { title, type, message, targetSegment } = req.body;
  if (!title || !message) { res.status(400).json({ error: "title e message são obrigatórios" }); return; }
  const [row] = await db.insert(campaignsTable).values({
    userId: req.user.id, title, type: type || "promo",
    message, targetSegment: targetSegment || "all", status: "draft", sentCount: 0,
  }).returning();
  await logAudit({ userId: req.user.id, action: "CAMPAIGN_CREATED", entity: "campaigns", entityId: row.id, description: `Campanha criada: ${title}`, details: { title, type, targetSegment } });
  res.status(201).json(fmt(row));
});

router.post("/campaigns/:id/send", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  const [campaign] = await db.select().from(campaignsTable)
    .where(and(eq(campaignsTable.id, id), eq(campaignsTable.userId, req.user.id)));
  if (!campaign) { res.status(404).json({ error: "Campanha não encontrada" }); return; }

  // In real implementation this would send WhatsApp messages via WA API
  // For now we simulate the count and mark as sent
  const { clientsTable } = await import("@workspace/db");
  const clients = await db.select().from(clientsTable).where(eq(clientsTable.userId, req.user.id));

  let targetClients = clients;
  const segment = campaign.targetSegment;

  if (segment === "birthday") {
    const now = new Date();
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    targetClients = clients.filter(c => c.birthday && c.birthday.toString().substring(5, 7) === mm);
  } else if (segment === "vip") {
    // VIP = clients with purchaseCount >= 5 (simulated via cashback points as proxy)
    targetClients = clients.filter(c => parseFloat(c.cashbackBalance ?? "0") >= 50);
  }

  const sentCount = targetClients.length || 1;

  const [updated] = await db.update(campaignsTable)
    .set({ status: "sent", sentCount, updatedAt: new Date() })
    .where(eq(campaignsTable.id, id))
    .returning();

  await logAudit({ userId: req.user.id, action: "CAMPAIGN_SENT", entity: "campaigns", entityId: id, description: `Campanha processada: ${campaign.title}`, details: { title: campaign.title, sentCount } });
  res.json({ ...fmt(updated), sentCount });
});

router.delete("/campaigns/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  await db.delete(campaignsTable).where(and(eq(campaignsTable.id, id), eq(campaignsTable.userId, req.user.id)));
  res.json({ success: true });
});

export default router;
