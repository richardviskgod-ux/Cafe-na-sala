import type { Request, Response, RequestHandler } from "express";
import { FinancialError } from "./financial-operations";

export function financialId(raw: string | string[]) {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const id = Number(value);
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(id) || id < 1) {
    throw new FinancialError(400, "Identificação inválida");
  }
  return id;
}

export function financialHandler(handler: (req: Request, res: Response) => Promise<void>): RequestHandler {
  return async (req, res) => {
    try { await handler(req, res); }
    catch (err) {
      if (err instanceof FinancialError) {
        res.status(err.status).json({ error: err.message }); return;
      }
      req.log.error({ err }, "Financial operation failed and was rolled back");
      res.status(500).json({ error: "Não foi possível concluir a operação. Nenhuma alteração foi salva." });
    }
  };
}
