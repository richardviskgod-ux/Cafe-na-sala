import { Router } from "express";
import axios from "axios";
import { db, settingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router = Router();

const MP_BASE = "https://api.mercadopago.com";

// POST /api/card/cobrar — create MP Point payment intent
router.post("/card/cobrar", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }

  const { amount, type } = req.body; // type: "credit_card" | "debit_card"
  if (!amount || isNaN(amount)) { res.status(400).json({ error: "Valor inválido" }); return; }

  const [s] = await db.select().from(settingsTable).where(eq(settingsTable.userId, req.user.id));

  if (s?.cardProvider !== "mercadopago") {
    res.status(400).json({ error: "Integração Mercado Pago não configurada" });
    return;
  }
  if (!s?.mercadopagoAccessToken) {
    res.status(400).json({ error: "Access Token do Mercado Pago não configurado" });
    return;
  }
  if (!s?.mercadopagoDeviceId) {
    res.status(400).json({ error: "ID do dispositivo (maquininha) não configurado" });
    return;
  }

  try {
    const resp = await axios.post(
      `${MP_BASE}/point/integration-api/devices/${s.mercadopagoDeviceId}/payment-intents`,
      {
        amount: Math.round(parseFloat(amount) * 100),
        additional_info: { print_on_terminal: true },
        description: "Pagamento Coffee in the Room",
        payment: { installments: 1, type: type || "credit_card" },
      },
      {
        headers: {
          Authorization: `Bearer ${s.mercadopagoAccessToken}`,
          "Content-Type": "application/json",
        },
      }
    );
    res.json({ id: resp.data.id, state: resp.data.state });
  } catch (e: any) {
    const msg = e.response?.data?.message || e.response?.data?.error || e.message;
    res.status(500).json({ error: `Erro Mercado Pago: ${msg}` });
  }
});

// GET /api/card/status/:id — poll MP Point payment intent status
router.get("/card/status/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }

  const [s] = await db.select().from(settingsTable).where(eq(settingsTable.userId, req.user.id));
  if (!s?.mercadopagoAccessToken) { res.status(400).json({ error: "Token não configurado" }); return; }

  try {
    const resp = await axios.get(
      `${MP_BASE}/point/integration-api/payment-intents/${req.params.id}`,
      { headers: { Authorization: `Bearer ${s.mercadopagoAccessToken}` } }
    );
    res.json({ id: req.params.id, state: resp.data.state });
  } catch (e: any) {
    const msg = e.response?.data?.message || e.message;
    res.status(500).json({ error: msg });
  }
});

// GET /api/card/devices — list paired MP Point devices
router.get("/card/devices", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }

  const [s] = await db.select().from(settingsTable).where(eq(settingsTable.userId, req.user.id));
  if (!s?.mercadopagoAccessToken) { res.status(400).json({ error: "Token não configurado" }); return; }

  try {
    const resp = await axios.get(`${MP_BASE}/point/integration-api/devices`, {
      headers: { Authorization: `Bearer ${s.mercadopagoAccessToken}` },
    });
    res.json(resp.data.devices || []);
  } catch (e: any) {
    const msg = e.response?.data?.message || e.message;
    res.status(500).json({ error: msg });
  }
});

export default router;
