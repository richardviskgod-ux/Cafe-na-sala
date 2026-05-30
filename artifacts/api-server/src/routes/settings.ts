import { Router, type IRouter } from "express";
import { db, settingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router: IRouter = Router();

function fmt(s: typeof settingsTable.$inferSelect) {
  return {
    id: s.id,
    storeName: s.storeName,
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
    updatedAt: s.updatedAt.toISOString(),
  };
}

router.get("/settings", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const [row] = await db.select().from(settingsTable).where(eq(settingsTable.userId, req.user.id));
  res.json(row ? fmt(row) : null);
});

router.put("/settings", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const {
    storeName, cnpj, address, phone, whatsapp, email,
    openTime, closeTime, workDays, currency, timezone, logoUrl, welcomeMessage, pixKey,
  } = req.body;

  const existing = await db.select().from(settingsTable).where(eq(settingsTable.userId, req.user.id));
  let row;
  if (existing.length > 0) {
    [row] = await db.update(settingsTable).set({
      storeName, cnpj, address, phone, whatsapp, email,
      openTime, closeTime, workDays, currency, timezone, logoUrl, welcomeMessage, pixKey,
      updatedAt: new Date(),
    }).where(eq(settingsTable.userId, req.user.id)).returning();
  } else {
    [row] = await db.insert(settingsTable).values({
      userId: req.user.id,
      storeName, cnpj, address, phone, whatsapp, email,
      openTime, closeTime, workDays, currency, timezone, logoUrl, welcomeMessage, pixKey,
    }).returning();
  }
  res.json(fmt(row));
});

export default router;
