import { Router, type IRouter } from "express";
import { db, inventoryCountsTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";

const router: IRouter = Router();

function fmt(c: typeof inventoryCountsTable.$inferSelect) {
  return {
    id: c.id, countDate: c.countDate, status: c.status, notes: c.notes,
    items: JSON.parse(c.itemsJson || "[]"), createdAt: c.createdAt.toISOString(),
  };
}

router.get("/inventory-counts", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const rows = await db.select().from(inventoryCountsTable)
    .where(eq(inventoryCountsTable.userId, req.user.id)).orderBy(desc(inventoryCountsTable.createdAt));
  res.json(rows.map(fmt));
});

router.post("/inventory-counts", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { countDate, notes, items } = req.body;
  const [row] = await db.insert(inventoryCountsTable).values({
    userId: req.user.id,
    countDate: countDate || new Date().toISOString().substring(0, 10),
    notes: notes || null, itemsJson: JSON.stringify(items || []),
  }).returning();
  res.status(201).json(fmt(row));
});

router.patch("/inventory-counts/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  const { status, notes, items } = req.body;
  const [row] = await db.update(inventoryCountsTable).set({
    status, notes, itemsJson: items ? JSON.stringify(items) : undefined, updatedAt: new Date(),
  }).where(and(eq(inventoryCountsTable.id, id), eq(inventoryCountsTable.userId, req.user.id))).returning();
  if (!row) { res.status(404).json({ error: "Contagem não encontrada" }); return; }
  res.json(fmt(row));
});

router.delete("/inventory-counts/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  await db.delete(inventoryCountsTable).where(and(eq(inventoryCountsTable.id, id), eq(inventoryCountsTable.userId, req.user.id)));
  res.json({ success: true });
});

export default router;
