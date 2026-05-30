import { useState, useEffect } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Copy, QrCode, Zap, Star, Shield, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

const PIX_KEY = "richard_ezequiel@jim.com";
const PLAN_PRICE = 100;
const PLAN_NAME = "Coffee in the Room — Plano Pro";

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

  const { data: settings } = useQuery<any>({
    queryKey: ["settings"],
    queryFn: async () => {
      const r = await fetch(`${BASE}/api/settings`, { credentials: "include" });
      if (!r.ok) return {};
      return r.json();
    },
  });

  const storeName = settings?.companyName || "sua empresa";

  function handleCopy() {
    copyToClipboard(PIX_KEY);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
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
              <span className="text-7xl font-black text-white">{PLAN_PRICE}</span>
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
              <p className="text-xs text-muted-foreground">Copie a chave abaixo e faça o pagamento no seu banco</p>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Chave PIX (E-mail)</p>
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
