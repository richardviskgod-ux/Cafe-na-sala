import { requireAuth } from "../middlewares/requireAuth";
import { Router, type IRouter } from "express";
import { db, clientsTable, productsTable, salesTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router: IRouter = Router();

router.post("/admin/reset", requireAuth, async (req, res) => {
  await db.delete(salesTable).where(eq(salesTable.userId, req.dbUser.id));
  await db.delete(clientsTable).where(eq(clientsTable.userId, req.dbUser.id));
  await db.delete(productsTable).where(eq(productsTable.userId, req.dbUser.id));
  res.json({ success: true });
});

export default router;
