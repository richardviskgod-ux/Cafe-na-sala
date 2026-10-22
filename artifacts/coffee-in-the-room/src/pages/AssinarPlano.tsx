import { customFetch } from "@workspace/api-client-react";
import { useState, useEffect } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Copy, QrCode, Zap, Star, Shield, RefreshCw, Gift, Share2, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import QRCodeLib from "qrcode";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

const PIX_KEY = "richard_ezequiel@jim.com";
const PLAN_PRICE = 200;
const PLAN_NAME = "Coffee in the Room — Plano Pro";

function crc16(str: string): number {
  let crc = 0xFFFF;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if (crc & 0x8000) crc = (crc << 1) ^ 0x1021;
      else crc = crc << 1;
    }
    crc &= 0xFFFF;
  }
  return crc;
}

function buildPixPayload(pixKey: string, name: string, amount: number): string {
  function emv(id: string, v: string) { return `${id}${v.length.toString().padStart(2, "0")}${v}`; }
  const merchant = emv("26", emv("00", "br.gov.bcb.pix") + emv("01", pixKey));
  const safeName = name.replace(/[^A-Za-z0-9 ]/g, "").slice(0, 25) || "COFFEE IN THE ROOM";
  const amountStr = amount.toFixed(2);
  const partial = emv("00", "01") + emv("01", "11") + merchant +
    emv("52", "0000") + emv("53", "986") + emv("54", amountStr) +
    emv("58", "BR") + emv("59", safeName) + emv("60", "Brasil") +
    emv("62", emv("05", "***")) + "6304";
  return partial + crc16(partial).toString(16).toUpperCase().padStart(4, "0");
}

function copyToClipboard(text: string) {
  navigator.clipboard.writeText(text).catch(() => {
    const el = document.createElement("textarea");
    el.value = text;
    document.body.appendChild(el);
    el.select();
    document.execCommand("copy");
    document.body.removeChild(el);
  });
}

export default function AssinarPlano() {
  const [copied, setCopied] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [refCopied, setRefCopied] = useState(false);

  const { data: settings } = useQuery<any>({
    queryKey: ["settings"],
    queryFn: async () => {
      const r = await customFetch(`${BASE}/api/settings`, { ...({ credentials: "include" }), responseType: "response" });
      if (!r.ok) return {};
      return r.json();
    },
  });

  const storeName = settings?.companyName || "sua empresa";

  useEffect(() => {
    const payload = buildPixPayload(PIX_KEY, "Coffee in the Room", PLAN_PRICE);
    QRCodeLib.toDataURL(payload, {
      errorCorrectionLevel: "M", margin: 2, width: 240,
      color: { dark: "#000000", light: "#ffffff" },
    }).then(setQrDataUrl).catch(() => {});
  }, []);

  const refCode = storeName.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10) || "MINHA LOJA";
  const refMsg = `Oi! Estou usando o *Coffee in the Room* pra gerenciar meu negócio e tô adorando! 🚀\nUse meu código *${refCode}* ao assinar e ganhe 5% de desconto na primeira mensalidade!\nAcesse: https://skgod.replit.app`;

  function handleCopy() {
    copyToClipboard(PIX_KEY);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  function handleRefShare() {
    if (navigator.share) {
      navigator.share({ title: "Coffee in the Room", text: refMsg }).catch(() => {});
    } else {
      copyToClipboard(refMsg);
      setRefCopied(true);
      setTimeout(() => setRefCopied(false), 2500);
    }
  }

  function handleRefWhatsApp() {
    window.open(`https://wa.me/?text=${encodeURIComponent(refMsg)}`, "_blank");
  }

  const features = [
    "Acesso completo a todos os módulos",
    "PDV, Estoque, Financeiro, RH",
    "IA Aurora — consultora inteligente",
    "WhatsApp integrado com clientes",
    "Relatórios e dashboards em tempo real",
    "Suporte via grupo WhatsApp",
  ];

  return (
    <DashboardLayout>
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Header */}
        <div className="text-center space-y-2 pb-2">
          <div className="inline-flex items-center gap-2 bg-primary/10 border border-primary/20 px-4 py-1.5 rounded-full text-primary text-sm font-medium mb-3">
            <Zap className="w-3.5 h-3.5" />
            Assinatura Mensal
          </div>
          <h1 className="text-4xl font-display font-bold text-white">
            Coffee in the Room
          </h1>
          <p className="text-muted-foreground text-lg">
            Sistema completo de gestão para {storeName}
          </p>
        </div>

        {/* Pricing card */}
        <div className="relative bg-gradient-to-br from-primary/20 to-violet-900/30 border border-primary/30 rounded-3xl p-8 text-center overflow-hidden">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-64 h-32 bg-primary/20 rounded-full filter blur-3xl pointer-events-none" />
          <div className="relative z-10">
            <div className="flex items-baseline justify-center gap-2 mb-1">
              <span className="text-muted-foreground text-xl">R$</span>
              <span className="text-5xl sm:text-7xl font-black text-white">{PLAN_PRICE.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              <span className="text-muted-foreground">/mês</span>
            </div>
            <p className="text-white/60 text-sm">Pagamento via PIX • Renovação mensal</p>
          </div>
        </div>

        {/* Features */}
        <div className="bg-black/20 border border-white/5 rounded-2xl p-6">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground/60 mb-4">O que está incluso</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {features.map(f => (
              <div key={f} className="flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="text-sm text-white/80">{f}</span>
              </div>
            ))}
          </div>
        </div>

        {/* PIX Payment */}
        <div className="bg-black/30 border border-white/10 rounded-2xl p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
              <QrCode className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <p className="text-white font-semibold">Pagar via PIX</p>
              <p className="text-xs text-muted-foreground">Escaneie o QR Code ou copie a chave abaixo</p>
            </div>
          </div>

          {/* QR Code */}
          {qrDataUrl && (
            <div className="flex flex-col sm:flex-row items-center gap-5 py-2">
              <div className="bg-white rounded-2xl p-3 shadow-lg shadow-black/40 shrink-0">
                <img src={qrDataUrl} alt="QR Code PIX" className="w-48 h-48" />
              </div>
              <div className="space-y-1.5 text-center sm:text-left">
                <p className="text-sm text-white font-medium">Aponte a câmera do seu banco</p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  O valor de <span className="text-emerald-400 font-semibold">R$ {PLAN_PRICE},00</span> já está preenchido automaticamente no QR Code.
                </p>
                <p className="text-xs text-muted-foreground">Beneficiário: <span className="text-white/70 font-mono">Coffee in the Room</span></p>
              </div>
            </div>
          )}

          {/* Chave PIX */}
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Ou copie a chave PIX (E-mail)</p>
            <div className="flex items-center gap-2">
              <div className="flex-1 bg-black/40 border border-white/10 rounded-xl px-4 py-3 font-mono text-white text-sm select-all">
                {PIX_KEY}
              </div>
              <button
                onClick={handleCopy}
                className={cn(
                  "flex items-center gap-2 px-4 py-3 rounded-xl border font-medium text-sm transition-all shrink-0",
                  copied
                    ? "bg-emerald-500/20 border-emerald-500/30 text-emerald-400"
                    : "bg-primary/20 border-primary/30 text-primary hover:bg-primary/30"
                )}
              >
                <Copy className="w-4 h-4" />
                {copied ? "Copiado!" : "Copiar"}
              </button>
            </div>
          </div>

          <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl px-4 py-3 text-xs text-amber-300/80 leading-relaxed">
            <strong className="text-amber-300">Importante:</strong> Após realizar o pagamento, envie o comprovante no grupo de suporte do WhatsApp para ativar ou renovar seu acesso.
          </div>

          {/* Confirm button */}
          {!confirmed ? (
            <button
              onClick={() => setConfirmed(true)}
              className="w-full py-4 rounded-2xl bg-gradient-to-r from-primary to-violet-600 text-white font-bold text-base hover:opacity-90 transition-opacity flex items-center justify-center gap-2 shadow-lg shadow-primary/20"
            >
              <RefreshCw className="w-5 h-5" />
              Já fiz o pagamento — Confirmar
            </button>
          ) : (
            <div className="w-full py-4 rounded-2xl bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 font-bold text-base flex items-center justify-center gap-2">
              <CheckCircle2 className="w-5 h-5" />
              Obrigado! Aguarde a confirmação no WhatsApp.
            </div>
          )}
        </div>

        {/* Indicação — cashback 5% */}
        <div className="bg-gradient-to-br from-orange-500/10 to-amber-500/5 border border-orange-500/20 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-500/10 border border-orange-500/20 flex items-center justify-center">
              <Gift className="w-5 h-5 text-orange-400" />
            </div>
            <div>
              <p className="text-white font-semibold flex items-center gap-2">
                Indique e ganhe 5% de cashback
              </p>
              <p className="text-xs text-muted-foreground">Para cada amigo que assinar usando seu código, você recebe 5% de desconto na próxima mensalidade</p>
            </div>
          </div>

          {/* Código de indicação */}
          <div className="space-y-1.5">
            <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Seu código de indicação</p>
            <div className="flex items-center gap-2">
              <div className="flex-1 bg-black/40 border border-orange-500/20 rounded-xl px-4 py-3 font-mono text-orange-300 text-sm font-bold tracking-widest select-all">
                {refCode}
              </div>
            </div>
          </div>

          <div className="bg-black/20 border border-white/5 rounded-xl px-4 py-3 text-xs text-white/60 leading-relaxed space-y-1">
            <p>✅ O amigo indicado ganha <strong className="text-white/80">5% de desconto</strong> na primeira mensalidade</p>
            <p>✅ Você ganha <strong className="text-white/80">5% de cashback</strong> na sua próxima renovação</p>
            <p>✅ Sem limite de indicações — quanto mais indicar, mais desconto acumula</p>
          </div>

          {/* Botões de compartilhar */}
          <div className="flex gap-2">
            <button
              onClick={handleRefWhatsApp}
              className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-green-600 hover:bg-green-700 text-white font-semibold text-sm transition-colors"
            >
              <Users className="w-4 h-4" />
              Indicar pelo WhatsApp
            </button>
            <button
              onClick={handleRefShare}
              className={cn(
                "flex items-center justify-center gap-2 px-4 py-3 rounded-xl border font-medium text-sm transition-all",
                refCopied
                  ? "bg-emerald-500/20 border-emerald-500/30 text-emerald-400"
                  : "bg-white/5 border-white/10 text-muted-foreground hover:text-white hover:border-white/20"
              )}
            >
              <Share2 className="w-4 h-4" />
              {refCopied ? "Copiado!" : "Compartilhar"}
            </button>
          </div>
        </div>

        {/* Trust */}
        <div className="flex items-center justify-center gap-6 text-xs text-muted-foreground/50 pb-4">
          <div className="flex items-center gap-1.5"><Shield className="w-3.5 h-3.5" /> Pagamento seguro</div>
          <div className="flex items-center gap-1.5"><Star className="w-3.5 h-3.5" /> Suporte incluso</div>
          <div className="flex items-center gap-1.5"><Zap className="w-3.5 h-3.5" /> Ativação imediata</div>
        </div>
      </div>
    </DashboardLayout>
  );
}
