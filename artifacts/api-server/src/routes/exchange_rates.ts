import { Router } from "express";
import { requireAuth } from "../middlewares/requireAuth";
import { logger } from "../lib/logger";
import { GetExchangeRatesResponse } from "@workspace/api-zod";

const router = Router();
type Pair = { bid: string; pctChange: string };
type Availability = { available: true; USDBRL: Pair; EURBRL: Pair } |
  { available: false; reason: string };
let cached: { value: Availability; expires: number } | undefined;
let pending: Promise<Availability> | undefined;

async function loadRates(): Promise<Availability> {
  try {
    const response = await fetch("https://economia.awesomeapi.com.br/json/last/USD-BRL,EUR-BRL", {
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error(`Exchange-rate provider returned ${response.status}`);
    const data = GetExchangeRatesResponse.parse({ ...(await response.json() as object), available: true });
    if (!data.USDBRL || !data.EURBRL) throw new Error("Missing exchange-rate quotes");
    for (const pair of [data.USDBRL, data.EURBRL]) {
      if (!pair || !Number.isFinite(Number(pair.bid)) || Number(pair.bid) <= 0 ||
          !Number.isFinite(Number(pair.pctChange))) throw new Error("Invalid exchange-rate response");
    }
    return { available: true, USDBRL: { bid: data.USDBRL.bid, pctChange: data.USDBRL.pctChange },
      EURBRL: { bid: data.EURBRL.bid, pctChange: data.EURBRL.pctChange } };
  } catch (err) {
    logger.warn({ err }, "Exchange rates temporarily unavailable");
    return { available: false, reason: "Cotações temporariamente indisponíveis." };
  }
}

router.get("/exchange-rates", requireAuth, async (_req, res) => {
  if (!cached || cached.expires <= Date.now()) {
    pending ??= loadRates().then((value) => {
      cached = { value, expires: Date.now() + 60_000 };
      return value;
    }).finally(() => { pending = undefined; });
    await pending;
  }
  // This endpoint reports provider availability explicitly; never fabricates rates.
  res.json(GetExchangeRatesResponse.parse(cached!.value));
});

export default router;
