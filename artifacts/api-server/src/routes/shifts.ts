import { Router, type IRouter } from "express";
import { db, shiftsTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";

const router: IRouter = Router();

function fmt(s: typeof shiftsTable.$inferSelect) {
  return {
    id: s.id,
    operatorName: s.operatorName,
    openedAt: s.openedAt.toISOString(),
    closedAt: s.closedAt?.toISOString() ?? null,
    openingBalance: parseFloat(s.openingBalance),
    closingBalance: s.closingBalance ? parseFloat(s.closingBalance) : null,
    totalSales: parseFloat(s.totalSales),
    totalExpenses: parseFloat(s.totalExpenses),
    salesCount: parseInt(String(s.salesCount)),
    notes: s.notes,
    status: s.status,
  };
}

router.get("/shifts", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const rows = await db.select().from(shiftsTable)
    .where(eq(shiftsTable.userId, req.user.id))
    .orderBy(desc(shiftsTable.openedAt))
    .limit(30);
  res.json(rows.map(fmt));
});

router.get("/shifts/current", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const [row] = await db.select().from(shiftsTable)
    .where(and(eq(shiftsTable.userId, req.user.id), eq(shiftsTable.status, "open")))
    .orderBy(desc(shiftsTable.openedAt))
    .limit(1);
  res.json(row ? fmt(row) : null);
});

router.post("/shifts/open", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { openingBalance, operatorName } = req.body;
  // Close any open shift first
  await db.update(shiftsTable).set({ status: "closed", closedAt: new Date() })
    .where(and(eq(shiftsTable.userId, req.user.id), eq(shiftsTable.status, "open")));
  const [row] = await db.insert(shiftsTable).values({
    userId: req.user.id,
    operatorName: operatorName || null,
    openingBalance: String(parseFloat(openingBalance ?? "0")),
    status: "open",
  }).returning();
  res.status(201).json(fmt(row));
});

router.post("/shifts/:id/close", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  const { closingBalance, notes } = req.body;
  const [row] = await db.update(shiftsTable).set({
    status: "closed",
    closedAt: new Date(),
    closingBalance: closingBalance ? String(parseFloat(closingBalance)) : null,
    notes: notes || null,
  }).where(and(eq(shiftsTable.id, id), eq(shiftsTable.userId, req.user.id))).returning();
  if (!row) { res.status(404).json({ error: "Turno não encontrado" }); return; }
  res.json(fmt(row));
});

router.patch("/shifts/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  const { totalSales, totalExpenses, salesCount } = req.body;
  const [row] = await db.update(shiftsTable).set({
    totalSales: totalSales !== undefined ? String(parseFloat(totalSales)) : undefined,
    totalExpenses: totalExpenses !== undefined ? String(parseFloat(totalExpenses)) : undefined,
    salesCount: salesCount !== undefined ? String(parseInt(salesCount)) : undefined,
  }).where(and(eq(shiftsTable.id, id), eq(shiftsTable.userId, req.user.id))).returning();
  res.json(fmt(row));
});

export default router;
