import { requireAuth } from "../middlewares/requireAuth";
import { Router, type IRouter } from "express";
import { db, campaignsTable, clientsTable, settingsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { logAudit } from "../lib/audit";
import { sendWhatsAppMessage, normalizeWhatsAppPhone } from "../lib/whatsapp";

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

  const [settings] = await db
    .select({ assistantConfig: settingsTable.assistantConfig })
    .from(settingsTable)
    .where(eq(settingsTable.userId, req.dbUser.id));

  const cfg = (settings?.assistantConfig && typeof settings.assistantConfig === "object")
    ? (settings.assistantConfig as Record<string, any>)
    : {};
  const phoneNumberId = typeof cfg.whatsappPhoneNumberId === "string" ? cfg.whatsappPhoneNumberId.trim() : "";

  if (!phoneNumberId) {
    res.status(400).json({
      error: "Configure o Phone Number ID do WhatsApp Business na Central Inteligente (/marketing-ia) antes de disparar campanhas.",
    });
    return;
  }

  const allClients = await db.select().from(clientsTable).where(eq(clientsTable.userId, req.dbUser.id));
  const mm = String(new Date().getMonth() + 1).padStart(2, "0");

  const targetClients = allClients.filter((c) => {
    if (!normalizeWhatsAppPhone(c.phone)) return false;
    if (campaign.targetSegment === "birthday") {
      return c.birthday?.substring(5, 7) === mm;
    }
    if (campaign.targetSegment === "vip") {
      return Number(c.totalPurchases || 0) >= 500;
    }
    return true;
  });

  if (targetClients.length === 0) {
    res.status(400).json({ error: "Nenhum cliente com telefone válido encontrado para o segmento selecionado." });
    return;
  }

  const templateName = typeof req.body?.templateName === "string" && req.body.templateName.trim()
    ? req.body.templateName.trim()
    : (typeof cfg.whatsappDefaultTemplate === "string" ? cfg.whatsappDefaultTemplate.trim() : "");
  const languageCode = typeof req.body?.languageCode === "string" && req.body.languageCode.trim()
    ? req.body.languageCode.trim()
    : (typeof cfg.whatsappDefaultLanguage === "string" && cfg.whatsappDefaultLanguage.trim() ? cfg.whatsappDefaultLanguage.trim() : "pt_BR");
  const useTemplate = Boolean(req.body?.useTemplate && templateName);

  let sentCount = 0;
  let failedCount = 0;
  let firstError: string | undefined;

  for (const client of targetClients) {
    const personalizedBody = campaign.message.replace(/\{\{\s*nome\s*\}\}/gi, client.name.split(" ")[0] || client.name);
    const result = await sendWhatsAppMessage({
      phoneNumberId,
      to: client.phone,
      type: useTemplate ? "template" : "text",
      body: personalizedBody,
      templateName: useTemplate ? templateName : undefined,
      languageCode: useTemplate ? languageCode : undefined,
    });
    if (result.ok) {
      sentCount += 1;
    } else {
      failedCount += 1;
      if (!firstError) firstError = result.error;
      // Stop immediately on auth/token error to avoid flooding Meta with invalid requests
      if (result.errorCode === 190) break;
    }
  }

  if (sentCount === 0) {
    res.status(502).json({
      error: firstError || "Nenhuma mensagem pôde ser entregue pela API do WhatsApp Business.",
      sentCount: 0,
      failedCount,
    });
    return;
  }

  const [updated] = await db
    .update(campaignsTable)
    .set({ status: "sent", sentCount: campaign.sentCount + sentCount, updatedAt: new Date() })
    .where(eq(campaignsTable.id, campaign.id))
    .returning();

  await logAudit({
    userId: req.dbUser.id,
    action: "CAMPAIGN_SENT",
    entity: "campaigns",
    entityId: campaign.id,
    description: `Campanha enviada via WhatsApp Business: ${campaign.title} (${sentCount} enviadas, ${failedCount} falhas)`,
    details: { sentCount, failedCount, targetSegment: campaign.targetSegment },
  });

  res.json({
    ...fmt(updated),
    sentCount,
    failedCount,
    firstError,
  });
});

router.delete("/campaigns/:id", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  await db.delete(campaignsTable).where(and(eq(campaignsTable.id, id), eq(campaignsTable.userId, req.dbUser.id)));
  res.json({ success: true });
});

export default router;
