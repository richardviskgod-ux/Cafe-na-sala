import { Router, type IRouter } from "express";
import { db, auditLogsTable } from "@workspace/db";
import { desc, eq } from "drizzle-orm";

const router: IRouter = Router();

router.get("/audit", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const rows = await db
    .select()
    .from(auditLogsTable)
    .where(eq(auditLogsTable.userId, req.user.id))
    .orderBy(desc(auditLogsTable.createdAt))
    .limit(500);
  res.json(rows.map(r => ({
    id: r.id,
    action: r.action,
    entity: r.entity,
    entityId: r.entityId,
    description: r.description,
    details: r.details,
    createdAt: r.createdAt.toISOString(),
  })));
});

router.post("/audit", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { action, entity, entityId, description, details } = req.body;
  if (!action || !entity || !description) { res.status(400).json({ error: "Campos obrigatórios ausentes" }); return; }
  const [row] = await db.insert(auditLogsTable).values({
    userId: req.user.id,
    action,
    entity,
    entityId: entityId ? String(entityId) : null,
    description,
    details: details ?? null,
  }).returning();
  res.status(201).json({ id: row.id });
});

export default router;
