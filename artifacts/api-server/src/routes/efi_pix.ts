import { Router } from "express";
import axios from "axios";
import https from "https";
import crypto from "crypto";
import { db, settingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router = Router();

function makeAgent(certBase64: string) {
  try {
    const pfx = Buffer.from(certBase64, "base64");
    return new https.Agent({ pfx, passphrase: "", rejectUnauthorized: false });
  } catch {
    return new https.Agent({ rejectUnauthorized: false });
  }
}

function baseURL(sandbox: boolean) {
  return sandbox
    ? "https://pix-h.api.efipay.com.br"
    : "https://pix.api.efipay.com.br";
}

async function getToken(clientId: string, clientSecret: string, agent: https.Agent, base: string) {
  const resp = await axios.post(
    `${base}/oauth/token`,
    { grant_type: "client_credentials" },
    {
      auth: { username: clientId, password: clientSecret },
      httpsAgent: agent,
      headers: { "Content-Type": "application/json" },
    }
  );
  return resp.data.access_token as string;
}

router.post("/pix/cobrar", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }

  const { amount } = req.body;
  if (!amount || isNaN(amount)) { res.status(400).json({ error: "Valor inválido" }); return; }

  const [s] = await db.select().from(settingsTable).where(eq(settingsTable.userId, req.user.id));

  if (!s?.efiClientId || !s?.efiClientSecret) {
    res.status(400).json({ error: "Credenciais do Efí Bank não configuradas. Acesse Configurações da Loja → Integração PIX." });
    return;
  }
  if (!s?.pixKey) {
    res.status(400).json({ error: "Chave PIX não cadastrada nas configurações." });
    return;
  }
  if (!s?.efiCertificateBase64) {
    res.status(400).json({ error: "Certificado .p12 não enviado. Acesse Configurações da Loja → Integração PIX." });
    return;
  }

  const sandbox = s.efiSandbox !== "false";
  const base = baseURL(sandbox);
  const agent = makeAgent(s.efiCertificateBase64);

  try {
    const token = await getToken(s.efiClientId, s.efiClientSecret, agent, base);
    const txid = crypto.randomBytes(17).toString("hex").slice(0, 35);

    const cobResp = await axios.put(
      `${base}/v2/cob/${txid}`,
      {
        calendario: { expiracao: 300 },
        valor: { original: parseFloat(amount).toFixed(2) },
        chave: s.pixKey,
        solicitacaoPagador: "Pagamento Coffee in the Room",
      },
      {
        httpsAgent: agent,
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      }
    );

    const locId = cobResp.data.loc?.id;
    const qrResp = await axios.get(`${base}/v2/loc/${locId}/qrcode`, {
      httpsAgent: agent,
      headers: { Authorization: `Bearer ${token}` },
    });

    res.json({
      txid,
      qrcode: qrResp.data.qrcode,
      imagemQrcode: qrResp.data.imagemQrcode,
      status: cobResp.data.status,
    });
  } catch (e: any) {
    const msg =
      e.response?.data?.mensagem ||
      e.response?.data?.message ||
      e.response?.data?.error_description ||
      e.message;
    res.status(500).json({ error: `Erro Efí Bank: ${msg}` });
  }
});

router.get("/pix/status/:txid", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }

  const [s] = await db.select().from(settingsTable).where(eq(settingsTable.userId, req.user.id));

  if (!s?.efiClientId || !s?.efiClientSecret || !s?.efiCertificateBase64) {
    res.status(400).json({ error: "Credenciais não configuradas" });
    return;
  }

  const sandbox = s.efiSandbox !== "false";
  const base = baseURL(sandbox);
  const agent = makeAgent(s.efiCertificateBase64);

  try {
    const token = await getToken(s.efiClientId, s.efiClientSecret, agent, base);
    const resp = await axios.get(`${base}/v2/cob/${req.params.txid}`, {
      httpsAgent: agent,
      headers: { Authorization: `Bearer ${token}` },
    });
    res.json({ txid: req.params.txid, status: resp.data.status });
  } catch (e: any) {
    const msg = e.response?.data?.mensagem || e.message;
    res.status(500).json({ error: msg });
  }
});

export default router;
