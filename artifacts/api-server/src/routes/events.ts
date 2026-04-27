import { Router, type IRouter } from "express";
import { db, calendarEventsTable } from "@workspace/db";
import { and, eq } from "drizzle-orm";

const router: IRouter = Router();

function fmt(e: typeof calendarEventsTable.$inferSelect) {
  return {
    id: e.id,
    title: e.title,
    amount: e.amount ? parseFloat(e.amount) : null,
    type: e.type,
    notes: e.notes,
    date: e.date.toISOString(),
    dateFormatted: e.date.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" }),
  };
}

router.get("/events", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const rows = await db.select().from(calendarEventsTable)
    .where(eq(calendarEventsTable.userId, req.user.id));
  res.json(rows.map(fmt));
});

router.post("/events", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { title, amount, type, notes, date } = req.body;
  if (!title || !date) { res.status(400).json({ error: "Título e data são obrigatórios" }); return; }
  const [row] = await db.insert(calendarEventsTable).values({
    userId: req.user.id,
    title,
    amount: amount ? String(parseFloat(amount)) : null,
    type: type || "reminder",
    notes: notes || null,
    date: new Date(date),
  }).returning();
  res.status(201).json(fmt(row));
});

router.delete("/events/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  await db.delete(calendarEventsTable).where(and(eq(calendarEventsTable.id, id), eq(calendarEventsTable.userId, req.user.id)));
  res.json({ success: true });
});

export default router;
