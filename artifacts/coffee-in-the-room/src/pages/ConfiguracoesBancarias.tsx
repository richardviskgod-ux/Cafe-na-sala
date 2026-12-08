import { customFetch } from "@workspace/api-client-react";
import { useState, useEffect, useRef, useCallback } from "react";
import QRCodeLib from "qrcode";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ModalPortal } from "@/components/ui/modal-portal";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Landmark, Save, Zap, Upload, CheckCircle, AlertCircle,
  ToggleLeft, ToggleRight, Eye, EyeOff, CreditCard, Hash,
  Lock, Loader2, KeyRound, Smartphone,
} from "lucide-react";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}
async function apiPost(path: string, body: unknown) {
  return apiFetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

interface StoreSettings {
  pixKey?: string;
  efiClientId?: string; efiClientSecret?: string;
  efiCertificateBase64?: string; efiCertificateLoaded?: boolean;
  efiSandbox?: boolean;
  cardProvider?: string;
  mercadopagoAccessToken?: string;
  mercadopagoDeviceId?: string;
  hasOwnerPin?: boolean;
  storeName?: string;
  companyName?: string;
}

/* ── PIX payload helpers (mesmo padrão EMV do PDV) ── */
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
function buildPixPayload(pixKey: string, name: string): string {
  function emv(id: string, v: string) { return `${id}${v.length.toString().padStart(2, "0")}${v}`; }
  const merchant = emv("26", emv("00", "br.gov.bcb.pix") + emv("01", pixKey));
  const safeName = name.replace(/[^A-Za-z0-9 ]/g, "").slice(0, 25) || "LOJA";
  const partial = emv("00", "01") + emv("01", "12") + merchant +
    emv("52", "0000") + emv("53", "986") + emv("58", "BR") +
    emv("59", safeName) + emv("60", "Brasil") + emv("62", emv("05", "***")) + "6304";
  return partial + crc16(partial).toString(16).toUpperCase().padStart(4, "0");
}

const CARD_PROVIDERS = [
  { key: "manual",      label: "Sem integração (confirmação manual)", color: "text-muted-foreground" },
  { key: "mercadopago", label: "Mercado Pago Point (automático)",     color: "text-sky-400" },
  { key: "stone",       label: "Stone",                               color: "text-emerald-400" },
  { key: "cielo",       label: "Cielo LIO",                          color: "text-blue-400" },
  { key: "pagbank",     label: "PagBank / PagSeguro",                 color: "text-orange-400" },
];

export default function ConfiguracoesBancarias() {
  const [form, setForm] = useState<StoreSettings>({});
  const [showSecret, setShowSecret] = useState(false);
  const [certFileName, setCertFileName] = useState("");
  const [testingConn, setTestingConn] = useState(false);
  const [pixQrDataUrl, setPixQrDataUrl] = useState("");
  const certInputRef = useRef<HTMLInputElement>(null);

  const generatePixQr = useCallback(async (key: string, name: string) => {
    if (!key) { setPixQrDataUrl(""); return; }
    try {
      const payload = buildPixPayload(key, name);
      const url = await QRCodeLib.toDataURL(payload, { errorCorrectionLevel: "M", margin: 2, width: 220, color: { dark: "#000000", light: "#ffffff" } });
      setPixQrDataUrl(url);
    } catch { setPixQrDataUrl(""); }
  }, []);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // PIN gate
  const [pinGateOpen, setPinGateOpen] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState("");
  const [pinVerifying, setPinVerifying] = useState(false);
  const [pinUnlocked, setPinUnlocked] = useState(false);

  const { data: settings, isLoading } = useQuery<StoreSettings>({
    queryKey: ["settings"],
    queryFn: () => apiFetch("/api/settings"),
    retry: false,
  });

  useEffect(() => {
    if (!settings) return;
    setForm(settings);
    if (settings.hasOwnerPin && !pinUnlocked) setPinGateOpen(true);
    generatePixQr(settings.pixKey || "", settings.storeName || settings.companyName || "LOJA");
  }, [settings]);

  const save = useMutation({
    mutationFn: (data: StoreSettings) => apiPost("/api/settings", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["settings"] });
      toast({ title: "Configurações bancárias salvas!" });
    },
    onError: (e: any) => toast({ title: "Erro ao salvar", description: e.message, variant: "destructive" }),
  });

  function handleCertUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setCertFileName(file.name);
    const reader = new FileReader();
    reader.onload = (ev) => {
      const b64 = (ev.target?.result as string).split(",")[1];
      setForm(f => ({ ...f, efiCertificateBase64: b64 }));
    };
    reader.readAsDataURL(file);
  }

  async function testConnection() {
    setTestingConn(true);
    try {
      await save.mutateAsync(form);
      const r = await customFetch(`${BASE}/api/pix/cobrar`, { ...({
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: 0.01 }),
      }), responseType: "response" });
      if (r.ok) {
        toast({ title: "✅ Conexão com Efí Bank funcionando!", description: "Credenciais válidas." });
      } else {
        const err = await r.json();
        toast({ title: "Erro na conexão", description: err.error, variant: "destructive" });
      }
    } catch (e: any) {
      toast({ title: "Erro", description: e.message, variant: "destructive" });
    } finally {
      setTestingConn(false);
    }
  }

  async function verifyPin() {
    setPinVerifying(true);
    setPinError("");
    try {
      const data = await apiPost("/api/settings/pin/verify", { pin: pinInput });
      if (data.ok) {
        setPinUnlocked(true);
        setPinGateOpen(false);
        setPinInput("");
      } else {
        setPinError("PIN incorreto. Tente novamente.");
      }
    } catch {
      setPinError("Erro ao verificar PIN.");
    } finally {
      setPinVerifying(false);
    }
  }

  if (isLoading) return (
    <DashboardLayout>
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    </DashboardLayout>
  );

  return (
    <DashboardLayout>
      {/* PIN Gate Modal */}
      <ModalPortal open={pinGateOpen}>
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-[#0f0f14] border border-white/10 rounded-2xl p-8 w-full max-w-sm max-h-[90vh] overflow-y-auto shadow-2xl flex flex-col items-center gap-5">
            <div className="w-16 h-16 bg-amber-500/10 border border-amber-500/20 rounded-2xl flex items-center justify-center">
              <Lock className="w-8 h-8 text-amber-400" />
            </div>
            <div className="text-center">
              <h2 className="text-xl font-bold text-white">Configurações Bancárias</h2>
              <p className="text-sm text-muted-foreground mt-1">Esta seção está protegida por PIN. Digite o PIN do dono para continuar.</p>
            </div>
            <div className="w-full space-y-3">
              <Input
                type="password" inputMode="numeric" maxLength={8}
                value={pinInput} onChange={e => { setPinInput(e.target.value.replace(/\D/g, "")); setPinError(""); }}
                onKeyDown={e => e.key === "Enter" && verifyPin()}
                placeholder="Digite o PIN (4-8 dígitos)"
                className="bg-black/30 border-white/10 text-white text-center text-xl tracking-[0.5em] font-mono"
                autoFocus
              />
              {pinError && (
                <div className="flex items-center gap-2 text-xs text-red-400">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />{pinError}
                </div>
              )}
              <Button onClick={verifyPin} disabled={pinInput.length < 4 || pinVerifying} className="w-full bg-amber-600 hover:bg-amber-700 font-bold">
                {pinVerifying ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Verificando...</> : <><KeyRound className="w-4 h-4 mr-2" /> Entrar</>}
              </Button>
            </div>
          </div>
        </div>
      </ModalPortal>

      <div className={`space-y-6 ${pinGateOpen ? "pointer-events-none blur-sm select-none" : ""}`}>
        {/* Header */}
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <Landmark className="w-8 h-8 text-emerald-400" /> Configurações Bancárias
            </h1>
            <p className="text-muted-foreground text-sm mt-1">PIX, maquininha de cartão e integrações de pagamento</p>
          </div>
          <Button className="bg-violet-600 hover:bg-violet-700" onClick={() => save.mutate(form)} disabled={save.isPending}>
            <Save className="w-4 h-4 mr-2" /> {save.isPending ? "Salvando..." : "Salvar Alterações"}
          </Button>
        </div>

        {/* PIX Key */}
        <Card className="bg-black/20 border-white/5">
          <CardContent className="p-5">
            <h2 className="text-base font-semibold text-white flex items-center gap-2 mb-4">
              <Smartphone className="w-5 h-5 text-emerald-400" /> Chave PIX
            </h2>
            <div>
              <label className="text-xs text-muted-foreground mb-1 flex items-center gap-1.5"><Hash className="w-3 h-3" /> Chave PIX para recebimento</label>
              <Input value={form.pixKey || ""} onChange={e => setForm(f => ({ ...f, pixKey: e.target.value }))}
                placeholder="CPF, CNPJ, e-mail, telefone ou chave aleatória"
                className="bg-black/30 border-white/10 text-white" />
              <p className="text-xs text-muted-foreground mt-1.5">
                Qualquer chave PIX cadastrada no seu banco. Usada para gerar QR Code no PDV e para cobrar clientes via WhatsApp.
              </p>
              {form.pixKey && (
                <div className="flex items-center gap-1.5 mt-2 text-xs text-emerald-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" />
                  Chave salva: <span className="font-mono text-white/80">{form.pixKey}</span>
                </div>
              )}
            </div>

            {/* QR Code preview — só aparece se já salvou uma chave */}
            {pixQrDataUrl && settings?.pixKey && (
              <div className="mt-5 pt-4 border-t border-white/5">
                <p className="text-xs font-semibold text-white/70 mb-3 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" />
                  QR Code estático para recebimento
                </p>
                <div className="flex flex-col sm:flex-row items-center gap-5">
                  <div className="bg-white rounded-2xl p-3 shadow-lg shadow-black/40 shrink-0">
                    <img src={pixQrDataUrl} alt="QR Code PIX" className="w-44 h-44" />
                  </div>
                  <div className="space-y-2 text-center sm:text-left">
                    <p className="text-sm text-white font-medium">Mostre para o cliente escanear</p>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      Este QR Code representa sua chave PIX e pode ser usado em qualquer situação — imprima, coloque no balcão ou compartilhe por foto.
                    </p>
                    <p className="text-xs font-mono text-emerald-400/80 break-all">{settings.pixKey}</p>
                    <a
                      href={pixQrDataUrl}
                      download={`pix-qrcode-${settings.pixKey?.replace(/[^a-zA-Z0-9]/g, "")}.png`}
                      className="inline-flex items-center gap-1.5 text-xs text-primary hover:text-primary/80 transition-colors font-medium mt-1"
                    >
                      ⬇ Baixar QR Code como imagem
                    </a>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Efí Bank Integration */}
        <Card className="bg-black/20 border-white/5 border-l-4 border-l-emerald-500/50">
          <CardContent className="p-5">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h2 className="text-base font-semibold text-white flex items-center gap-2">
                  <Zap className="w-5 h-5 text-emerald-400" /> Integração PIX — Efí Bank
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">Verificação automática de pagamento no PDV</p>
              </div>
              <button onClick={() => setForm(f => ({ ...f, efiSandbox: !f.efiSandbox }))}
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-white/10 text-xs text-muted-foreground hover:border-white/20 transition-colors">
                {form.efiSandbox !== false
                  ? <><ToggleLeft className="w-4 h-4 text-amber-400" /> Homologação (teste)</>
                  : <><ToggleRight className="w-4 h-4 text-emerald-400" /> Produção</>}
              </button>
            </div>

            {form.efiSandbox !== false && (
              <div className="flex items-center gap-2 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2 mb-4">
                <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                <p className="text-xs text-amber-300">Modo homologação ativo — use as credenciais de teste do painel Efí Bank. Ative <strong>Produção</strong> para cobranças reais.</p>
              </div>
            )}

            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Client ID</label>
                <Input value={form.efiClientId || ""} onChange={e => setForm(f => ({ ...f, efiClientId: e.target.value }))}
                  placeholder="Client_Id_..." className="bg-black/30 border-white/10 text-white font-mono text-xs" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Client Secret</label>
                <div className="relative">
                  <Input type={showSecret ? "text" : "password"} value={form.efiClientSecret || ""}
                    onChange={e => setForm(f => ({ ...f, efiClientSecret: e.target.value }))}
                    placeholder="Client_Secret_..." className="bg-black/30 border-white/10 text-white font-mono text-xs pr-9" />
                  <button onClick={() => setShowSecret(s => !s)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-white">
                    {showSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-4">
              <label className="text-xs text-muted-foreground mb-2 block">Certificado .p12 (exigido pelo Banco Central)</label>
              <div className="flex items-center gap-3">
                <button onClick={() => certInputRef.current?.click()}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-xs text-white transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  {certFileName || "Selecionar arquivo .p12"}
                </button>
                {(form.efiCertificateLoaded || certFileName) && (
                  <span className="flex items-center gap-1 text-xs text-emerald-400">
                    <CheckCircle className="w-3.5 h-3.5" />
                    {certFileName || "Certificado carregado"}
                  </span>
                )}
                <input ref={certInputRef} type="file" accept=".p12,.pfx" className="hidden" onChange={handleCertUpload} />
              </div>
              <p className="text-xs text-muted-foreground mt-1.5">
                Gere o certificado no painel Efí Bank em: <span className="text-white/60">API → Credenciais → Criar aplicação → Baixar certificado</span>
              </p>
            </div>

            <div className="mt-4 bg-black/20 rounded-xl p-4 border border-white/5 space-y-1.5">
              <p className="text-xs font-semibold text-white/80 mb-2">Como obter as credenciais:</p>
              {[
                "1. Acesse efibank.com.br e entre na sua conta",
                "2. Vá em API → Credenciais → Criar aplicação",
                "3. Copie o Client ID e o Client Secret",
                "4. Baixe o certificado .p12 e faça upload acima",
                "5. Cadastre a mesma Chave PIX que está na conta Efí Bank",
              ].map((s, i) => <p key={i} className="text-xs text-muted-foreground">{s}</p>)}
            </div>

            <div className="flex gap-3 mt-4">
              <Button onClick={() => save.mutate(form)} disabled={save.isPending} className="bg-violet-600 hover:bg-violet-700">
                <Save className="w-4 h-4 mr-2" /> Salvar
              </Button>
              <Button variant="outline" onClick={testConnection} disabled={testingConn || !form.efiClientId}
                className="border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10">
                {testingConn ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Testando...</> : <><Zap className="w-4 h-4 mr-2" /> Testar Conexão</>}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Card Machine Integration */}
        <Card className="bg-black/20 border-white/5 border-l-4 border-l-sky-500/50">
          <CardContent className="p-5">
            <div className="mb-5">
              <h2 className="text-base font-semibold text-white flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-sky-400" /> Maquininha de Cartão
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">Integração para pagamentos com cartão de crédito e débito no PDV</p>
            </div>

            <div className="mb-4">
              <label className="text-xs text-muted-foreground mb-2 block">Selecione sua maquininha</label>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {CARD_PROVIDERS.map(p => (
                  <button key={p.key} onClick={() => setForm(f => ({ ...f, cardProvider: p.key }))}
                    className={`flex items-center gap-2 px-3 py-2.5 rounded-lg border text-xs text-left transition-all ${
                      (form.cardProvider ?? "manual") === p.key
                        ? "border-sky-500/50 bg-sky-500/10"
                        : "border-white/5 bg-white/3 hover:border-white/10"
                    }`}>
                    <CreditCard className={`w-3.5 h-3.5 shrink-0 ${(form.cardProvider ?? "manual") === p.key ? p.color : "text-muted-foreground"}`} />
                    <span className={(form.cardProvider ?? "manual") === p.key ? "text-white" : "text-muted-foreground"}>{p.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {(form.cardProvider === "stone" || form.cardProvider === "cielo" || form.cardProvider === "pagbank") && (
              <div className="bg-amber-500/10 border border-amber-500/20 rounded-lg px-4 py-3 mb-4 flex gap-2">
                <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-300 space-y-1">
                  <p className="font-semibold">{CARD_PROVIDERS.find(p => p.key === form.cardProvider)?.label} — confirmação manual</p>
                  <p>Esta maquininha não possui API de integração web. No PDV, o sistema exibe o valor e você confirma manualmente após o cliente passar o cartão.</p>
                </div>
              </div>
            )}

            {form.cardProvider === "mercadopago" && (
              <div className="space-y-4">
                <div className="bg-sky-500/10 border border-sky-500/20 rounded-lg px-4 py-3 flex gap-2">
                  <Zap className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                  <div className="text-xs text-sky-300 space-y-1">
                    <p className="font-semibold">Verificação automática ativa</p>
                    <p>O sistema envia o pagamento direto para a maquininha Point. Quando o cliente passar o cartão, o sistema detecta e registra automaticamente.</p>
                  </div>
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 flex items-center gap-1.5"><Eye className="w-3 h-3" /> Access Token (Mercado Pago)</label>
                  <div className="relative">
                    <Input type={showSecret ? "text" : "password"} value={form.mercadopagoAccessToken || ""}
                      onChange={e => setForm(f => ({ ...f, mercadopagoAccessToken: e.target.value }))}
                      placeholder="APP_USR-..." className="bg-black/30 border-white/10 text-white font-mono text-xs pr-9" />
                    <button onClick={() => setShowSecret(s => !s)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-white">
                      {showSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">ID da Maquininha (Device ID)</label>
                  <Input value={form.mercadopagoDeviceId || ""} onChange={e => setForm(f => ({ ...f, mercadopagoDeviceId: e.target.value }))}
                    placeholder="PAX_A910__..." className="bg-black/30 border-white/10 text-white font-mono text-xs" />
                  <p className="text-xs text-muted-foreground mt-1">Encontre em: painel MP → Point → Meus dispositivos</p>
                </div>
              </div>
            )}

            <div className="flex gap-3 mt-4">
              <Button onClick={() => save.mutate(form)} disabled={save.isPending} className="bg-violet-600 hover:bg-violet-700">
                <Save className="w-4 h-4 mr-2" /> Salvar
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}
