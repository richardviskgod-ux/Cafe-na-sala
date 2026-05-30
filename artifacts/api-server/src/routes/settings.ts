import { Router, type IRouter } from "express";
import { db, settingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router: IRouter = Router();

function fmt(s: typeof settingsTable.$inferSelect) {
  return {
    id: s.id,
    storeName: s.storeName,
    companyName: s.storeName,
    cnpj: s.cnpj,
    address: s.address,
    phone: s.phone,
    whatsapp: s.whatsapp,
    email: s.email,
    openTime: s.openTime,
    closeTime: s.closeTime,
    workDays: s.workDays,
    currency: s.currency,
    timezone: s.timezone,
    logoUrl: s.logoUrl,
    welcomeMessage: s.welcomeMessage,
    pixKey: s.pixKey,
    efiClientId: s.efiClientId,
    efiClientSecret: s.efiClientSecret,
    efiCertificateLoaded: !!s.efiCertificateBase64,
    efiSandbox: s.efiSandbox !== "false",
    cardProvider: s.cardProvider ?? "manual",
    mercadopagoAccessToken: s.mercadopagoAccessToken,
    mercadopagoDeviceId: s.mercadopagoDeviceId,
    updatedAt: s.updatedAt.toISOString(),
  };
}

router.get("/settings", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const [row] = await db.select().from(settingsTable).where(eq(settingsTable.userId, req.user.id));
  res.json(row ? fmt(row) : null);
});

async function upsertSettings(userId: string, body: any) {
  const {
    storeName, companyName, cnpj, address, phone, whatsapp, email,
    openTime, closeTime, workDays, currency, timezone, logoUrl, welcomeMessage,
    pixKey, efiClientId, efiClientSecret, efiCertificateBase64, efiSandbox,
    cardProvider, mercadopagoAccessToken, mercadopagoDeviceId,
  } = body;
  const name = storeName || companyName;
  const sandboxVal = efiSandbox === false ? "false" : "true";

  const existing = await db.select().from(settingsTable).where(eq(settingsTable.userId, userId));
  let row;
  const fields: any = {
    storeName: name, cnpj, address, phone, whatsapp, email,
    openTime, closeTime, workDays, currency, timezone, logoUrl, welcomeMessage,
    pixKey, efiClientId, efiClientSecret, efiSandbox: sandboxVal,
    cardProvider, mercadopagoAccessToken, mercadopagoDeviceId,
    updatedAt: new Date(),
  };
  if (efiCertificateBase64) fields.efiCertificateBase64 = efiCertificateBase64;

  if (existing.length > 0) {
    [row] = await db.update(settingsTable).set(fields).where(eq(settingsTable.userId, userId)).returning();
  } else {
    [row] = await db.insert(settingsTable).values({ userId, ...fields }).returning();
  }
  return row;
}

router.put("/settings", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const row = await upsertSettings(req.user.id, req.body);
  res.json(fmt(row));
});

router.post("/settings", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const row = await upsertSettings(req.user.id, req.body);
  res.json(fmt(row));
});

export default router;
