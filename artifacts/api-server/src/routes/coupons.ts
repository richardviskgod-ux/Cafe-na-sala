import { Router, type IRouter } from "express";
import { db, couponsTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";

const router: IRouter = Router();

function fmt(c: typeof couponsTable.$inferSelect) {
  return {
    id: c.id,
    code: c.code,
    description: c.description,
    type: c.type,
    value: parseFloat(c.value),
    minOrderValue: c.minOrderValue ? parseFloat(c.minOrderValue) : null,
    maxDiscount: c.maxDiscount ? parseFloat(c.maxDiscount) : null,
    usageLimit: c.usageLimit,
    usageCount: c.usageCount,
    active: c.active,
    validFrom: c.validFrom,
    validUntil: c.validUntil,
    createdAt: c.createdAt.toISOString(),
  };
}

router.get("/coupons", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const rows = await db.select().from(couponsTable)
    .where(eq(couponsTable.userId, req.user.id))
    .orderBy(desc(couponsTable.createdAt));
  res.json(rows.map(fmt));
});

router.post("/coupons", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { code, description, type, value, minOrderValue, maxDiscount, usageLimit, validFrom, validUntil } = req.body;
  if (!code || !value) { res.status(400).json({ error: "code e value são obrigatórios" }); return; }
  const [row] = await db.insert(couponsTable).values({
    userId: req.user.id,
    code: code.toUpperCase().trim(),
    description: description || null,
    type: type || "percent",
    value: String(parseFloat(value)),
    minOrderValue: minOrderValue ? String(parseFloat(minOrderValue)) : null,
    maxDiscount: maxDiscount ? String(parseFloat(maxDiscount)) : null,
    usageLimit: usageLimit ? parseInt(usageLimit) : null,
    validFrom: validFrom || null,
    validUntil: validUntil || null,
  }).returning();
  res.status(201).json(fmt(row));
});

router.patch("/coupons/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  const { active, code, description, type, value, usageLimit, validFrom, validUntil } = req.body;
  const [row] = await db.update(couponsTable).set({
    active, code: code?.toUpperCase().trim(), description, type,
    value: value ? String(parseFloat(value)) : undefined,
    usageLimit: usageLimit ? parseInt(usageLimit) : undefined,
    validFrom, validUntil,
  }).where(and(eq(couponsTable.id, id), eq(couponsTable.userId, req.user.id))).returning();
  if (!row) { res.status(404).json({ error: "Cupom não encontrado" }); return; }
  res.json(fmt(row));
});

router.delete("/coupons/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  await db.delete(couponsTable).where(and(eq(couponsTable.id, id), eq(couponsTable.userId, req.user.id)));
  res.json({ success: true });
});

// Validate coupon (for PDV)
router.post("/coupons/validate", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { code, orderValue } = req.body;
  const [coupon] = await db.select().from(couponsTable)
    .where(and(eq(couponsTable.userId, req.user.id), eq(couponsTable.code, code.toUpperCase().trim())));
  if (!coupon) { res.status(404).json({ error: "Cupom não encontrado" }); return; }
  if (!coupon.active) { res.status(400).json({ error: "Cupom inativo" }); return; }
  const today = new Date().toISOString().split("T")[0];
  if (coupon.validFrom && today < coupon.validFrom) { res.status(400).json({ error: "Cupom ainda não vigente" }); return; }
  if (coupon.validUntil && today > coupon.validUntil) { res.status(400).json({ error: "Cupom expirado" }); return; }
  if (coupon.usageLimit && coupon.usageCount >= coupon.usageLimit) { res.status(400).json({ error: "Limite de uso atingido" }); return; }
  const ov = parseFloat(orderValue || "0");
  if (coupon.minOrderValue && ov < parseFloat(coupon.minOrderValue)) {
    res.status(400).json({ error: `Pedido mínimo: R$ ${parseFloat(coupon.minOrderValue).toFixed(2)}` }); return;
  }
  let discount = 0;
  if (coupon.type === "percent") {
    discount = ov * (parseFloat(coupon.value) / 100);
    if (coupon.maxDiscount) discount = Math.min(discount, parseFloat(coupon.maxDiscount));
  } else {
    discount = parseFloat(coupon.value);
  }
  res.json({ ...fmt(coupon), discount: Math.min(discount, ov) });
});

export default router;
