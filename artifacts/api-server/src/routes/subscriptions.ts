import { Router, type IRouter } from "express";
import { db, subscriptionsTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";
import { logAudit } from "../lib/audit";

const router: IRouter = Router();

function fmt(s: typeof subscriptionsTable.$inferSelect) {
  return {
    id: s.id,
    clientId: s.clientId,
    clientName: s.clientName,
    planName: s.planName,
    description: s.description,
    amount: parseFloat(s.amount),
    billingCycle: s.billingCycle,
    status: s.status,
    startDate: s.startDate,
    nextBillingDate: s.nextBillingDate,
    paymentMethod: s.paymentMethod,
    autoRenew: s.autoRenew,
    notes: s.notes,
    createdAt: s.createdAt.toISOString(),
  };
}

router.get("/subscriptions", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const rows = await db.select().from(subscriptionsTable)
    .where(eq(subscriptionsTable.userId, req.user.id))
    .orderBy(desc(subscriptionsTable.createdAt));
  res.json(rows.map(fmt));
});

router.post("/subscriptions", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { clientId, clientName, planName, description, amount, billingCycle, startDate, nextBillingDate, paymentMethod, notes } = req.body;
  if (!planName || !amount) { res.status(400).json({ error: "planName e amount são obrigatórios" }); return; }
  const [row] = await db.insert(subscriptionsTable).values({
    userId: req.user.id, clientId: clientId || null, clientName: clientName || null,
    planName, description: description || null, amount: String(parseFloat(amount)),
    billingCycle: billingCycle || "monthly", status: "active",
    startDate: startDate || new Date().toISOString().split("T")[0],
    nextBillingDate: nextBillingDate || null, paymentMethod: paymentMethod || null,
    notes: notes || null,
  }).returning();
  await logAudit({ userId: req.user.id, action: "SUBSCRIPTION_CREATED", entity: "subscriptions", entityId: row.id, description: `Assinatura criada: ${planName}`, details: { planName, amount } });
  res.status(201).json(fmt(row));
});

router.patch("/subscriptions/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  const { status, planName, amount, billingCycle, nextBillingDate, paymentMethod, notes } = req.body;
  const [row] = await db.update(subscriptionsTable).set({
    status, planName, amount: amount ? String(parseFloat(amount)) : undefined,
    billingCycle, nextBillingDate, paymentMethod, notes, updatedAt: new Date(),
  }).where(and(eq(subscriptionsTable.id, id), eq(subscriptionsTable.userId, req.user.id))).returning();
  if (!row) { res.status(404).json({ error: "Assinatura não encontrada" }); return; }
  res.json(fmt(row));
});

router.delete("/subscriptions/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  await db.delete(subscriptionsTable).where(and(eq(subscriptionsTable.id, id), eq(subscriptionsTable.userId, req.user.id)));
  res.json({ success: true });
});

export default router;
