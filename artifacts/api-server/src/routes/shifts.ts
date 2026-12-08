import { requireAuth } from "../middlewares/requireAuth";
import { Router, type IRouter } from "express";
import { db, shiftsTable, salesTable, cashFlowTable } from "@workspace/db";
import { eq, and, desc, gte, isNull } from "drizzle-orm";

const router: IRouter = Router();

function fmt(s: typeof shiftsTable.$inferSelect) {
  return {
    id: s.id,
    operatorName: s.operatorName,
    openedAt: s.openedAt.toISOString(),
    closedAt: s.closedAt?.toISOString() ?? null,
    openingBalance: parseFloat(s.openingBalance),
    closingBalance: s.closingBalance !== null ? parseFloat(s.closingBalance) : null,
    expectedBalance: s.expectedBalance !== null ? parseFloat(s.expectedBalance) : null,
    blindCountBreakdown: s.blindCountBreakdown ?? null,
    totalSales: parseFloat(s.totalSales),
    totalExpenses: parseFloat(s.totalExpenses),
    salesCount: parseInt(String(s.salesCount)),
    notes: s.notes,
    status: s.status,
  };
}

router.get("/shifts", requireAuth, async (req, res) => {
  const rows = await db.select().from(shiftsTable)
    .where(eq(shiftsTable.userId, req.dbUser.id))
    .orderBy(desc(shiftsTable.openedAt))
    .limit(30);
  res.json(rows.map(fmt));
});

router.get("/shifts/current", requireAuth, async (req, res) => {
  const [row] = await db.select().from(shiftsTable)
    .where(and(eq(shiftsTable.userId, req.dbUser.id), eq(shiftsTable.status, "open")))
    .orderBy(desc(shiftsTable.openedAt))
    .limit(1);
  res.json(row ? fmt(row) : null);
});

router.post("/shifts/open", requireAuth, async (req, res) => {
  const { openingBalance, operatorName } = req.body;
  const parsedOpening = parseFloat(String(openingBalance ?? "0"));
  if (!Number.isFinite(parsedOpening) || parsedOpening < 0) {
    res.status(400).json({ error: "Saldo inicial inválido" });
    return;
  }
  await db.update(shiftsTable).set({ status: "closed", closedAt: new Date() })
    .where(and(eq(shiftsTable.userId, req.dbUser.id), eq(shiftsTable.status, "open")));
  const [row] = await db.insert(shiftsTable).values({
    userId: req.dbUser.id,
    operatorName: operatorName || null,
    openingBalance: parsedOpening.toFixed(2),
    status: "open",
  }).returning();
  res.status(201).json(fmt(row));
});

router.post("/shifts/:id/close", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) {
    res.status(400).json({ error: "Turno inválido" });
    return;
  }

  const [existing] = await db.select().from(shiftsTable)
    .where(and(eq(shiftsTable.id, id), eq(shiftsTable.userId, req.dbUser.id)));
  if (!existing) {
    res.status(404).json({ error: "Turno não encontrado" });
    return;
  }
  if (existing.status === "closed") {
    res.status(409).json({ error: "Este turno já foi fechado." });
    return;
  }

  const hasBlindFields = req.body?.countedCash !== undefined || req.body?.countedCard !== undefined || req.body?.countedPix !== undefined;
  const countedCash = hasBlindFields ? Number(req.body.countedCash) : Number(req.body?.closingBalance);
  const countedCard = hasBlindFields ? Number(req.body.countedCard ?? 0) : 0;
  const countedPix = hasBlindFields ? Number(req.body.countedPix ?? 0) : 0;

  if (!Number.isFinite(countedCash) || countedCash < 0 ||
      !Number.isFinite(countedCard) || countedCard < 0 ||
      !Number.isFinite(countedPix) || countedPix < 0) {
    res.status(400).json({ error: "Informe a contagem manual válida (valores maiores ou iguais a zero)." });
    return;
  }

  const countedTotalCents =
    Math.round(countedCash * 100) +
    Math.round(countedCard * 100) +
    Math.round(countedPix * 100);

  // Authoritative server calculation of sales and cashflow during the shift
  const [shiftSales, shiftCash] = await Promise.all([
    db.select().from(salesTable).where(and(
      eq(salesTable.userId, req.dbUser.id),
      isNull(salesTable.cancelledAt),
      gte(salesTable.date, existing.openedAt),
    )),
    db.select().from(cashFlowTable).where(and(
      eq(cashFlowTable.userId, req.dbUser.id),
      gte(cashFlowTable.date, existing.openedAt),
    )),
  ]);

  let totalSalesCents = 0;
  const systemByMethodCents = { dinheiro: 0, card: 0, pix: 0 };
  for (const s of shiftSales) {
    const cents = Math.round(Number(s.totalValue) * 100);
    totalSalesCents += cents;
    const pm = (s.paymentMethod || "").toLowerCase();
    if (pm === "dinheiro") systemByMethodCents.dinheiro += cents;
    else if (pm === "pix") systemByMethodCents.pix += cents;
    else systemByMethodCents.card += cents;
  }

  let cashInCents = 0;
  let cashOutCents = 0;
  for (const c of shiftCash) {
    const cents = Math.round(Number(c.amount) * 100);
    if (c.type === "income") cashInCents += cents;
    else cashOutCents += cents;
  }

  const openingCents = Math.round(Number(existing.openingBalance) * 100);
  const expectedTotalCents = openingCents + cashInCents - cashOutCents;
  const differenceCents = countedTotalCents - expectedTotalCents;

  const breakdown = {
    blindClosing: true,
    counted: {
      cash: Math.round(countedCash * 100) / 100,
      card: Math.round(countedCard * 100) / 100,
      pix: Math.round(countedPix * 100) / 100,
      total: countedTotalCents / 100,
    },
    system: {
      openingBalance: openingCents / 100,
      salesDinheiro: systemByMethodCents.dinheiro / 100,
      salesCard: systemByMethodCents.card / 100,
      salesPix: systemByMethodCents.pix / 100,
      totalSales: totalSalesCents / 100,
      totalExpenses: cashOutCents / 100,
      expectedTotal: expectedTotalCents / 100,
    },
    difference: differenceCents / 100,
  };

  const [row] = await db.update(shiftsTable).set({
    status: "closed",
    closedAt: new Date(),
    closingBalance: (countedTotalCents / 100).toFixed(2),
    expectedBalance: (expectedTotalCents / 100).toFixed(2),
    totalSales: (totalSalesCents / 100).toFixed(2),
    totalExpenses: (cashOutCents / 100).toFixed(2),
    salesCount: String(shiftSales.length),
    blindCountBreakdown: breakdown,
    notes: req.body?.notes || null,
  }).where(and(eq(shiftsTable.id, id), eq(shiftsTable.userId, req.dbUser.id))).returning();

  res.json(fmt(row));
});

router.patch("/shifts/:id", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const { totalSales, totalExpenses, salesCount } = req.body;
  const [row] = await db.update(shiftsTable).set({
    totalSales: totalSales !== undefined ? String(parseFloat(totalSales)) : undefined,
    totalExpenses: totalExpenses !== undefined ? String(parseFloat(totalExpenses)) : undefined,
    salesCount: salesCount !== undefined ? String(parseInt(salesCount)) : undefined,
  }).where(and(eq(shiftsTable.id, id), eq(shiftsTable.userId, req.dbUser.id))).returning();
  res.json(fmt(row));
});

export default router;
