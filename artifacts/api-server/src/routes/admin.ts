import { requireAuth } from "../middlewares/requireAuth";
import { Router, type IRouter } from "express";
import { db, clientsTable, productsTable, salesTable, traceEventsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router: IRouter = Router();

router.post("/admin/reset", requireAuth, async (req, res) => {
  const [trace] = await db.select({ id: traceEventsTable.id }).from(traceEventsTable).where(eq(traceEventsTable.userId, req.dbUser.id)).limit(1);
  if (trace) { res.status(409).json({ error: "Há registros de rastreabilidade e auditoria. O reset genérico foi bloqueado para preservar esse histórico." }); return; }
  await db.delete(salesTable).where(eq(salesTable.userId, req.dbUser.id));
  await db.delete(clientsTable).where(eq(clientsTable.userId, req.dbUser.id));
  await db.delete(productsTable).where(eq(productsTable.userId, req.dbUser.id));
  res.json({ success: true });
});

export default router;
