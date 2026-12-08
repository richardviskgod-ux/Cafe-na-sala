import { ReplitConnectors } from "@replit/connectors-sdk";

const GRAPH_VERSION = "v23.0";
const CONNECTOR_NAME = "whatsapp-business";

let connectorsInstance: ReplitConnectors | null = null;
function getConnectors() {
  if (!connectorsInstance) {
    connectorsInstance = new ReplitConnectors();
  }
  return connectorsInstance;
}

export interface WhatsAppStatus {
  connected: boolean;
  connectorLinked: boolean;
  operational: boolean;
  status: "connected" | "needs_phone_id" | "token_invalid" | "phone_invalid" | "not_connected" | "error";
  message: string;
  accountName?: string;
  phoneNumberId?: string;
  displayPhoneNumber?: string;
  verifiedName?: string;
  qualityRating?: string;
}

export interface WhatsAppPhoneNumberInfo {
  id: string;
  displayPhoneNumber: string;
  verifiedName: string;
  qualityRating?: string;
}

export interface WhatsAppSendResult {
  ok: boolean;
  messageId?: string;
  to: string;
  error?: string;
  errorCode?: number;
}

export function normalizeWhatsAppPhone(raw: string): string | null {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) return null;
  if ((digits.length === 10 || digits.length === 11) && !digits.startsWith("55")) {
    return `55${digits}`;
  }
  return digits;
}

export function formatMetaError(metaErr: any, fallback = "Falha na API do WhatsApp Business."): { message: string; code?: number } {
  const err = metaErr?.error || metaErr;
  const code = typeof err?.code === "number" ? err.code : undefined;
  const rawMsg = typeof err?.message === "string" ? err.message : "";

  switch (code) {
    case 190:
      return {
        code,
        message: "Token de acesso do WhatsApp Business inválido ou expirado (erro 190). Atualize o token na conexão do Replit.",
      };
    case 131047:
      return {
        code,
        message: "Janela de 24h encerrada para este cliente (erro 131047). Fora da janela, use um template aprovado pela Meta.",
      };
    case 131026:
      return {
        code,
        message: "Mensagem não entregue: número sem WhatsApp ativo ou versão incompatível (erro 131026).",
      };
    case 130429:
      return {
        code,
        message: "Limite de taxa da API atingido (erro 130429). Aguarde alguns segundos e tente novamente.",
      };
    case 132000:
    case 132001:
      return {
        code,
        message: "Template não encontrado, não aprovado ou com idioma/parâmetros incompatíveis na Meta.",
      };
    case 100:
      return {
        code,
        message: rawMsg
          ? `Parâmetro inválido na Meta API (erro 100): ${rawMsg}`
          : "Parâmetro ou ID inválido na Meta API (erro 100). Verifique o Phone Number ID.",
      };
    default:
      return {
        code,
        message: rawMsg || fallback,
      };
  }
}

async function graphRequest(
  path: string,
  init?: { method?: string; headers?: Record<string, string>; body?: string },
): Promise<{ ok: boolean; status: number; data: any; connectorError?: string }> {
  try {
    const res = await getConnectors().proxy(CONNECTOR_NAME, `/${GRAPH_VERSION}${path}`, init);
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  } catch (err: any) {
    return {
      ok: false,
      status: 0,
      data: null,
      connectorError: err?.message || "Conexão WhatsApp Business indisponível.",
    };
  }
}

export async function getWhatsAppStatus(opts: { phoneNumberId?: string; wabaId?: string }): Promise<WhatsAppStatus> {
  const phoneNumberId = (opts.phoneNumberId || "").trim();

  const me = await graphRequest("/me", { method: "GET" });
  if (me.connectorError) {
    return {
      connected: false,
      connectorLinked: false,
      operational: false,
      status: "not_connected",
      message: "Conexão oficial do WhatsApp Business não encontrada neste ambiente.",
    };
  }

  if (!me.ok) {
    const formatted = formatMetaError(me.data);
    const isTokenError = me.status === 401 || formatted.code === 190;
    return {
      connected: false,
      connectorLinked: true,
      operational: false,
      status: isTokenError ? "token_invalid" : "error",
      message: formatted.message,
      phoneNumberId: phoneNumberId || undefined,
    };
  }

  const accountName = typeof me.data?.name === "string" ? me.data.name : undefined;

  if (!phoneNumberId) {
    return {
      connected: true,
      connectorLinked: true,
      operational: false,
      status: "needs_phone_id",
      accountName,
      message: "Conta Meta conectada! Informe o Phone Number ID (ou busque pelo WABA ID) para liberar os envios.",
    };
  }

  const phoneCheck = await graphRequest(
    `/${encodeURIComponent(phoneNumberId)}?fields=id,display_phone_number,verified_name,quality_rating`,
    { method: "GET" },
  );

  if (!phoneCheck.ok) {
    const formatted = formatMetaError(phoneCheck.data, "Phone Number ID não encontrado ou sem permissão.");
    return {
      connected: true,
      connectorLinked: true,
      operational: false,
      status: "phone_invalid",
      accountName,
      phoneNumberId,
      message: formatted.message,
    };
  }

  return {
    connected: true,
    connectorLinked: true,
    operational: true,
    status: "connected",
    accountName,
    phoneNumberId,
    displayPhoneNumber: phoneCheck.data?.display_phone_number,
    verifiedName: phoneCheck.data?.verified_name,
    qualityRating: phoneCheck.data?.quality_rating,
    message: phoneCheck.data?.display_phone_number
      ? `WhatsApp Business ativo (${phoneCheck.data.display_phone_number}). Envios de mensagens e campanhas liberados.`
      : "WhatsApp Business conectado e operacional. Envios de mensagens e campanhas liberados.",
  };
}

export async function listWhatsAppPhoneNumbers(wabaId: string): Promise<{ ok: boolean; numbers: WhatsAppPhoneNumberInfo[]; error?: string }> {
  const cleanId = wabaId.trim();
  if (!cleanId) return { ok: false, numbers: [], error: "Informe o WABA ID (WhatsApp Business Account ID)." };

  const res = await graphRequest(`/${encodeURIComponent(cleanId)}/phone_numbers`, { method: "GET" });
  if (res.connectorError) {
    return { ok: false, numbers: [], error: res.connectorError };
  }
  if (!res.ok) {
    return { ok: false, numbers: [], error: formatMetaError(res.data).message };
  }

  const rows = Array.isArray(res.data?.data) ? res.data.data : [];
  return {
    ok: true,
    numbers: rows.map((n: any) => ({
      id: String(n.id || ""),
      displayPhoneNumber: String(n.display_phone_number || ""),
      verifiedName: String(n.verified_name || ""),
      qualityRating: n.quality_rating ? String(n.quality_rating) : undefined,
    })),
  };
}

export async function sendWhatsAppMessage(params: {
  phoneNumberId: string;
  to: string;
  type: "text" | "template";
  body?: string;
  templateName?: string;
  languageCode?: string;
}): Promise<WhatsAppSendResult> {
  const normalizedTo = normalizeWhatsAppPhone(params.to);
  if (!normalizedTo) {
    return { ok: false, to: params.to, error: "Número de telefone inválido (use DDD + número, ex: 27999999999)." };
  }

  const phoneNumberId = params.phoneNumberId.trim();
  if (!phoneNumberId) {
    return { ok: false, to: normalizedTo, error: "Phone Number ID não configurado na Central Inteligente." };
  }

  const payload =
    params.type === "template"
      ? {
          messaging_product: "whatsapp",
          to: normalizedTo,
          type: "template",
          template: {
            name: (params.templateName || "hello_world").trim(),
            language: { code: (params.languageCode || "pt_BR").trim() },
          },
        }
      : {
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: normalizedTo,
          type: "text",
          text: {
            body: (params.body || "").trim(),
            preview_url: true,
          },
        };

  const res = await graphRequest(`/${encodeURIComponent(phoneNumberId)}/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (res.connectorError) {
    return { ok: false, to: normalizedTo, error: res.connectorError };
  }

  if (!res.ok) {
    const formatted = formatMetaError(res.data);
    return { ok: false, to: normalizedTo, error: formatted.message, errorCode: formatted.code };
  }

  const messageId = res.data?.messages?.[0]?.id;
  return { ok: true, to: normalizedTo, messageId };
}
