import { requireAuth } from "../middlewares/requireAuth";
import { Router, type IRouter } from "express";
import { db, timeClockTable } from "@workspace/db";
import { eq, and, desc, gte, isNull } from "drizzle-orm";

const router: IRouter = Router();

function fmt(r: typeof timeClockTable.$inferSelect) {
  const durationMs = r.clockOut
    ? r.clockOut.getTime() - r.clockIn.getTime() - (r.breakMinutes || 0) * 60000
    : Date.now() - r.clockIn.getTime();
  const durationHrs = Math.max(0, durationMs / 3600000);
  return {
    id: r.id, employeeId: r.employeeId, employeeName: r.employeeName,
    clockIn: r.clockIn.toISOString(), clockOut: r.clockOut?.toISOString() || null,
    breakMinutes: r.breakMinutes || 0, notes: r.notes,
    durationHrs: parseFloat(durationHrs.toFixed(2)), createdAt: r.createdAt.toISOString(),
  };
}

router.get("/time-clock", requireAuth, async (req, res) => {
  const rows = await db.select().from(timeClockTable)
    .where(eq(timeClockTable.userId, req.dbUser.id)).orderBy(desc(timeClockTable.clockIn)).limit(200);
  res.json(rows.map(fmt));
});

router.get("/time-clock/active", requireAuth, async (req, res) => {
  const rows = await db.select().from(timeClockTable)
    .where(and(eq(timeClockTable.userId, req.dbUser.id), isNull(timeClockTable.clockOut)));
  res.json(rows.map(fmt));
});

router.post("/time-clock/clock-in", requireAuth, async (req, res) => {
  const { employeeId, employeeName, notes } = req.body;
  if (!employeeId || !employeeName) { res.status(400).json({ error: "employeeId e employeeName são obrigatórios" }); return; }
  const [row] = await db.insert(timeClockTable).values({
    userId: req.dbUser.id, employeeId, employeeName, clockIn: new Date(), notes: notes || null,
  }).returning();
  res.status(201).json(fmt(row));
});

router.post("/time-clock/:id/clock-out", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const { breakMinutes, notes } = req.body;
  const [row] = await db.update(timeClockTable).set({
    clockOut: new Date(), breakMinutes: breakMinutes || 0, notes: notes || null,
  }).where(and(eq(timeClockTable.id, id), eq(timeClockTable.userId, req.dbUser.id))).returning();
  if (!row) { res.status(404).json({ error: "Registro não encontrado" }); return; }
  res.json(fmt(row));
});

router.delete("/time-clock/:id", requireAuth, async (req, res) => {
  await db.delete(timeClockTable).where(and(eq(timeClockTable.id, parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id)), eq(timeClockTable.userId, req.dbUser.id)));
  res.json({ success: true });
});

export default router;
