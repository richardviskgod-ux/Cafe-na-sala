import { Router, type RequestHandler, type Request, type Response } from "express";
import { ZodError, z } from "zod/v4";
import { requireAuth } from "../middlewares/requireAuth";
import { traceContext, TraceError } from "../lib/trace-context";
import { performTraceAction } from "../lib/trace-actions";
import { traceFilters, traceWorkspaces, getTraceWorkspace, getTraceUnit, exportTrace } from "../lib/trace-queries";

const router = Router();
function safe(handler: (req: Request, res: Response) => Promise<unknown>): RequestHandler {
  return async (req, res, next) => {
    try { await handler(req, res); } catch (error) {
      if (error instanceof ZodError) { res.status(400).json({ error: error.issues.map(i => `${i.path.join(".")}: ${i.message}`).join("; ") }); return; }
      if (error instanceof TraceError) { res.status(error.status).json({ error: error.message }); return; }
      const pg = error as { code?: string; cause?: { code?: string; constraint?: string }; constraint?: string };
      if (pg.code === "23505" || pg.cause?.code === "23505") {
        const constraint = pg.constraint || pg.cause?.constraint || "";
        res.status(409).json({ error: constraint.includes("serial") ? "Número de série duplicado. Esta série já foi cadastrada nesta empresa." : "Código, lote, veículo ou documento já cadastrado. Confira para evitar duplicidade." }); return;
      }
      if (pg.code === "23503" || pg.cause?.code === "23503") { res.status(409).json({ error: "Registro vinculado ao histórico; não é possível excluir ou usar uma referência inexistente." }); return; }
      next(error);
    }
  };
}
router.get("/traceability/workspaces", requireAuth, safe(async (req, res) => { res.json(await traceWorkspaces(req.dbUser.id)); }));
router.get("/traceability/:workspaceId", requireAuth, safe(async (req, res) => {
  res.json(await getTraceWorkspace(await traceContext(req.dbUser, String(req.params.workspaceId)), traceFilters.parse(req.query)));
}));
router.get("/traceability/:workspaceId/units/:id", requireAuth, safe(async (req, res) => {
  res.json(await getTraceUnit(await traceContext(req.dbUser, String(req.params.workspaceId)), z.coerce.number().int().positive().parse(req.params.id)));
}));
router.post("/traceability/:workspaceId/actions", requireAuth, safe(async (req, res) => {
  res.json(await performTraceAction(await traceContext(req.dbUser, String(req.params.workspaceId)), req.body));
}));
router.get("/traceability/:workspaceId/report", requireAuth, safe(async (req, res) => {
  const csv = await exportTrace(await traceContext(req.dbUser, String(req.params.workspaceId)), traceFilters.parse(req.query));
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="rastreabilidade.csv"');
  res.setHeader("Cache-Control", "no-store");
  res.send(csv);
}));
export default router;
