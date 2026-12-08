import { requireAuth } from "../middlewares/requireAuth";
import { Router, type IRouter } from "express";
import { db, settingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import crypto from "crypto";

const router: IRouter = Router();

function hashPin(pin: string, userId: string) {
  return crypto.createHash("sha256").update(`${pin}:citr-pin:${userId}`).digest("hex");
}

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
    hasOwnerPin: !!s.ownerPin,
    businessProfile: (s.businessProfile === "varejo" || s.businessProfile === "oficina" ? s.businessProfile : "geral") as "geral" | "varejo" | "oficina",
    updatedAt: s.updatedAt.toISOString(),
  };
}

router.get("/settings", requireAuth, async (req, res) => {
  const [row] = await db.select().from(settingsTable).where(eq(settingsTable.userId, req.dbUser.id));
  res.json(row ? fmt(row) : null);
});

async function upsertSettings(userId: string, body: any) {
  const {
    storeName, companyName, cnpj, address, phone, whatsapp, email,
    openTime, closeTime, workDays, currency, timezone, logoUrl, welcomeMessage,
    pixKey, efiClientId, efiClientSecret, efiCertificateBase64, efiSandbox,
    cardProvider, mercadopagoAccessToken, mercadopagoDeviceId, businessProfile,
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
  if (businessProfile === "geral" || businessProfile === "varejo" || businessProfile === "oficina") {
    fields.businessProfile = businessProfile;
  }
  if (efiCertificateBase64) fields.efiCertificateBase64 = efiCertificateBase64;

  if (existing.length > 0) {
    [row] = await db.update(settingsTable).set(fields).where(eq(settingsTable.userId, userId)).returning();
  } else {
    [row] = await db.insert(settingsTable).values({ userId, ...fields }).returning();
  }
  return row;
}

router.patch("/settings/business-profile", requireAuth, async (req, res) => {
  const profile = req.body?.businessProfile;
  if (profile !== "geral" && profile !== "varejo" && profile !== "oficina") {
    res.status(400).json({ error: "Perfil inválido. Escolha entre geral, varejo ou oficina." });
    return;
  }
  const [row] = await db.insert(settingsTable)
    .values({ userId: req.dbUser.id, businessProfile: profile })
    .onConflictDoUpdate({
      target: settingsTable.userId,
      set: { businessProfile: profile, updatedAt: new Date() },
    })
    .returning();
  res.json(fmt(row));
});

router.put("/settings", requireAuth, async (req, res) => {
  const row = await upsertSettings(req.dbUser.id, req.body);
  res.json(fmt(row));
});

router.post("/settings", requireAuth, async (req, res) => {
  const row = await upsertSettings(req.dbUser.id, req.body);
  res.json(fmt(row));
});

// PIN management
router.post("/settings/pin/set", requireAuth, async (req, res) => {
  const { pin, currentPin } = req.body;
  if (!pin || typeof pin !== "string" || pin.length < 4) {
    res.status(400).json({ error: "PIN deve ter ao menos 4 dígitos" }); return;
  }
  const uid = req.dbUser.id;
  const [row] = await db.select().from(settingsTable).where(eq(settingsTable.userId, uid));
  if (row?.ownerPin) {
    if (!currentPin || hashPin(String(currentPin), uid) !== row.ownerPin) {
      res.status(403).json({ error: "PIN atual incorreto" }); return;
    }
  }
  const hashed = hashPin(pin, uid);
  if (row) {
    await db.update(settingsTable).set({ ownerPin: hashed, updatedAt: new Date() }).where(eq(settingsTable.userId, uid));
  } else {
    await db.insert(settingsTable).values({ userId: uid, ownerPin: hashed });
  }
  res.json({ ok: true });
});

router.post("/settings/pin/verify", requireAuth, async (req, res) => {
  const { pin } = req.body;
  if (!pin || typeof pin !== "string") { res.json({ ok: false }); return; }
  const uid = req.dbUser.id;
  const [row] = await db.select().from(settingsTable).where(eq(settingsTable.userId, uid));
  if (!row?.ownerPin) { res.json({ ok: true }); return; }
  res.json({ ok: hashPin(pin, uid) === row.ownerPin });
});

router.delete("/settings/pin", requireAuth, async (req, res) => {
  const { pin } = req.body;
  const uid = req.dbUser.id;
  const [row] = await db.select().from(settingsTable).where(eq(settingsTable.userId, uid));
  if (row?.ownerPin && (!pin || hashPin(String(pin), uid) !== row.ownerPin)) {
    res.status(403).json({ error: "PIN incorreto" }); return;
  }
  await db.update(settingsTable).set({ ownerPin: null, updatedAt: new Date() }).where(eq(settingsTable.userId, uid));
  res.json({ ok: true });
});

export default router;
