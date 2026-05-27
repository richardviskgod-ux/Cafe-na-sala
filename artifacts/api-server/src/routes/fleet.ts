import { Router, type IRouter } from "express";
import { db, fleetTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

const router: IRouter = Router();

function fmt(r: typeof fleetTable.$inferSelect) {
  return {
    id: r.id, plate: r.plate, model: r.model, year: r.year, driver: r.driver,
    fuel: r.fuel, status: r.status, lastMaintenance: r.lastMaintenance,
    nextMaintenance: r.nextMaintenance, odometer: parseFloat(r.odometer as string),
    fuelCost: parseFloat(r.fuelCost as string), maintenanceCost: parseFloat(r.maintenanceCost as string),
    notes: r.notes, createdAt: r.createdAt.toISOString(),
  };
}

router.get("/fleet", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const rows = await db.select().from(fleetTable).where(eq(fleetTable.userId, req.user.id));
  res.json(rows.map(fmt));
});

router.post("/fleet", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { plate, model, year, driver, fuel, status, lastMaintenance, nextMaintenance, odometer, fuelCost, maintenanceCost, notes } = req.body;
  if (!plate || !model) { res.status(400).json({ error: "plate e model são obrigatórios" }); return; }
  const [row] = await db.insert(fleetTable).values({
    userId: req.user.id, plate, model, year: year || new Date().getFullYear(),
    driver: driver || null, fuel: fuel || "Gasolina", status: status || "active",
    lastMaintenance: lastMaintenance || null, nextMaintenance: nextMaintenance || null,
    odometer: (odometer || 0).toString(), fuelCost: (fuelCost || 0).toString(),
    maintenanceCost: (maintenanceCost || 0).toString(), notes: notes || null,
  }).returning();
  res.status(201).json(fmt(row));
});

router.patch("/fleet/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  const updates: any = {};
  ["plate", "model", "year", "driver", "fuel", "status", "lastMaintenance", "nextMaintenance", "odometer", "fuelCost", "maintenanceCost", "notes"].forEach(f => {
    if (req.body[f] !== undefined) {
      updates[f] = ["odometer", "fuelCost", "maintenanceCost"].includes(f) ? req.body[f].toString() : req.body[f];
    }
  });
  const [row] = await db.update(fleetTable).set(updates).where(and(eq(fleetTable.id, id), eq(fleetTable.userId, req.user.id))).returning();
  if (!row) { res.status(404).json({ error: "Veículo não encontrado" }); return; }
  res.json(fmt(row));
});

router.delete("/fleet/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  await db.delete(fleetTable).where(and(eq(fleetTable.id, parseInt(req.params.id)), eq(fleetTable.userId, req.user.id)));
  res.json({ success: true });
});

export default router;
