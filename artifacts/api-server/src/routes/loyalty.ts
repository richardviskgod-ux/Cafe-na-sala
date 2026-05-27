import { Router, type IRouter } from "express";
import { db, loyaltyTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";

const router: IRouter = Router();

function getTier(points: number) {
  if (points >= 5000) return "platinum";
  if (points >= 1500) return "gold";
  if (points >= 500) return "silver";
  return "bronze";
}

function fmt(r: typeof loyaltyTable.$inferSelect) {
  return {
    id: r.id, clientId: r.clientId, clientName: r.clientName,
    points: r.points, totalSpent: parseFloat(r.totalSpent as string),
    tier: getTier(r.points), joinDate: r.joinDate, lastActivity: r.lastActivity,
    notes: r.notes, createdAt: r.createdAt.toISOString(),
  };
}

router.get("/loyalty", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const rows = await db.select().from(loyaltyTable).where(eq(loyaltyTable.userId, req.user.id)).orderBy(desc(loyaltyTable.points));
  res.json(rows.map(fmt));
});

router.post("/loyalty", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { clientId, clientName, points, totalSpent, joinDate, notes } = req.body;
  if (!clientName) { res.status(400).json({ error: "clientName é obrigatório" }); return; }
  const pts = parseInt(points) || 0;
  const [row] = await db.insert(loyaltyTable).values({
    userId: req.user.id, clientId: clientId || null, clientName,
    points: pts, totalSpent: (totalSpent || 0).toString(), tier: getTier(pts),
    joinDate: joinDate || new Date().toISOString().substring(0, 10), notes: notes || null,
  }).returning();
  res.status(201).json(fmt(row));
});

router.post("/loyalty/:id/points", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  const { amount } = req.body;
  const [existing] = await db.select().from(loyaltyTable).where(and(eq(loyaltyTable.id, id), eq(loyaltyTable.userId, req.user.id)));
  if (!existing) { res.status(404).json({ error: "Registro não encontrado" }); return; }
  const newPoints = existing.points + (parseInt(amount) || 0);
  const today = new Date().toISOString().substring(0, 10);
  const [row] = await db.update(loyaltyTable).set({ points: newPoints, tier: getTier(newPoints), lastActivity: today }).where(eq(loyaltyTable.id, id)).returning();
  res.json(fmt(row));
});

router.patch("/loyalty/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  const updates: any = {};
  ["clientName", "points", "totalSpent", "joinDate", "notes"].forEach(f => {
    if (req.body[f] !== undefined) {
      if (f === "totalSpent") updates[f] = req.body[f].toString();
      else updates[f] = req.body[f];
    }
  });
  if (updates.points !== undefined) updates.tier = getTier(updates.points);
  const [row] = await db.update(loyaltyTable).set(updates).where(and(eq(loyaltyTable.id, id), eq(loyaltyTable.userId, req.user.id))).returning();
  if (!row) { res.status(404).json({ error: "Não encontrado" }); return; }
  res.json(fmt(row));
});

router.delete("/loyalty/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  await db.delete(loyaltyTable).where(and(eq(loyaltyTable.id, parseInt(req.params.id)), eq(loyaltyTable.userId, req.user.id)));
  res.json({ success: true });
});

export default router;
