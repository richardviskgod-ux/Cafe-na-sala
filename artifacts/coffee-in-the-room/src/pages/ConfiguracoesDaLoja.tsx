import { useState, useEffect, useRef } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Settings2, Save, Building, Phone, MapPin, Mail, FileText, Hash, Clock, Zap, Upload, CheckCircle, AlertCircle, ToggleLeft, ToggleRight, Eye, EyeOff, CreditCard } from "lucide-react";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await fetch(`${BASE}${path}`, { credentials: "include", ...opts });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface StoreSettings {
  companyName?: string; storeName?: string; cnpj?: string; phone?: string; email?: string;
  address?: string; city?: string; state?: string; zipCode?: string;
  openingHours?: string; instagram?: string; website?: string;
  receiptHeader?: string; receiptFooter?: string; currency?: string;
  pixKey?: string;
  efiClientId?: string; efiClientSecret?: string;
  efiCertificateBase64?: string; efiCertificateLoaded?: boolean;
  efiSandbox?: boolean;
  cardProvider?: string;
  mercadopagoAccessToken?: string;
  mercadopagoDeviceId?: string;
}

const CARD_PROVIDERS = [
  { key: "manual", label: "Sem integração (confirmação manual)", color: "text-muted-foreground" },
  { key: "mercadopago", label: "Mercado Pago Point (automático)", color: "text-sky-400" },
  { key: "stone", label: "Stone", color: "text-emerald-400" },
  { key: "cielo", label: "Cielo LIO", color: "text-blue-400" },
  { key: "pagbank", label: "PagBank / PagSeguro", color: "text-orange-400" },
];

export default function ConfiguracoesDaLoja() {
  const [form, setForm] = useState<StoreSettings>({});
  const [saved, setSaved] = useState(false);
  const [showSecret, setShowSecret] = useState(false);
  const [certFileName, setCertFileName] = useState("");
  const [testingConn, setTestingConn] = useState(false);
  const certInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: settings, isLoading } = useQuery<StoreSettings>({
    queryKey: ["settings"],
    queryFn: () => apiFetch("/api/settings"),
    retry: false,
  });

  useEffect(() => {
    if (settings) setForm(settings);
  }, [settings]);

  const save = useMutation({
    mutationFn: (data: StoreSettings) => apiFetch("/api/settings", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["settings"] });
      toast({ title: "Configurações salvas com sucesso!" });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    },
    onError: (e: any) => toast({ title: "Erro ao salvar", description: e.message, variant: "destructive" }),
  });

  function field(key: keyof StoreSettings, label: string, placeholder: string, icon: React.ReactNode, type = "text") {
    return (
      <div>
        <label className="text-xs text-muted-foreground mb-1 flex items-center gap-1.5">{icon}{label}</label>
        <Input type={type} value={(form[key] as string) || ""} onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}
          placeholder={placeholder} className="bg-black/30 border-white/10 text-white" />
      </div>
    );
  }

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
      const r = await fetch(`${BASE}/api/pix/cobrar`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: 0.01 }),
      });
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

  if (isLoading) return <DashboardLayout><div className="flex items-center justify-center h-64"><div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" /></div></DashboardLayout>;

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <Settings2 className="w-8 h-8 text-slate-400" /> Configurações da Loja
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Dados da empresa, contato e integração PIX</p>
          </div>
          <Button className={saved ? "bg-emerald-600 hover:bg-emerald-700" : "bg-violet-600 hover:bg-violet-700"}
            onClick={() => save.mutate(form)} disabled={save.isPending}>
            <Save className="w-4 h-4 mr-2" />
            {save.isPending ? "Salvando..." : saved ? "Salvo!" : "Salvar Alterações"}
          </Button>
        </div>

        <div className="grid lg:grid-cols-2 gap-4">
          {/* Company info */}
          <Card className="bg-black/20 border-white/5">
            <CardContent className="p-4">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2 mb-4">
                <Building className="w-4 h-4 text-violet-400" /> Dados da Empresa
              </h2>
              <div className="space-y-3">
                {field("companyName", "Nome da Empresa *", "ex: Coffee in the Room", <Building className="w-3 h-3" />)}
                {field("cnpj", "CNPJ", "00.000.000/0001-00", <Hash className="w-3 h-3" />)}
                {field("address", "Endereço", "Rua, número, bairro", <MapPin className="w-3 h-3" />)}
                <div className="grid grid-cols-2 gap-3">
                  {field("city", "Cidade", "ex: São Paulo", <MapPin className="w-3 h-3" />)}
                  {field("state", "Estado", "SP", <MapPin className="w-3 h-3" />)}
                </div>
                {field("zipCode", "CEP", "00000-000", <MapPin className="w-3 h-3" />)}
              </div>
            </CardContent>
          </Card>

          {/* Contact */}
          <Card className="bg-black/20 border-white/5">
            <CardContent className="p-4">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2 mb-4">
                <Phone className="w-4 h-4 text-blue-400" /> Contato & Online
              </h2>
              <div className="space-y-3">
                {field("phone", "Telefone / WhatsApp", "(27) 99999-9999", <Phone className="w-3 h-3" />)}
                {field("email", "E-mail", "contato@empresa.com.br", <Mail className="w-3 h-3" />, "email")}
                {field("instagram", "Instagram", "@suaempresa", <Building className="w-3 h-3" />)}
                {field("website", "Website", "www.suaempresa.com.br", <Building className="w-3 h-3" />)}
                {field("openingHours", "Horário de Funcionamento", "Seg-Sex 9h-18h, Sáb 9h-13h", <Clock className="w-3 h-3" />)}
              </div>
            </CardContent>
          </Card>

          {/* Fiscal */}
          <Card className="bg-black/20 border-white/5">
            <CardContent className="p-4">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2 mb-4">
                <FileText className="w-4 h-4 text-emerald-400" /> Cupom Fiscal
              </h2>
              <div className="space-y-3">
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Cabeçalho do Cupom</label>
                  <textarea value={form.receiptHeader || ""} onChange={e => setForm(f => ({ ...f, receiptHeader: e.target.value }))}
                    placeholder="Texto exibido no topo do cupom..."
                    className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white resize-none h-20" />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Rodapé do Cupom</label>
                  <textarea value={form.receiptFooter || ""} onChange={e => setForm(f => ({ ...f, receiptFooter: e.target.value }))}
                    placeholder="ex: Obrigado pela preferência! Volte sempre."
                    className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white resize-none h-20" />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* PIX key */}
          <Card className="bg-black/20 border-white/5">
            <CardContent className="p-4">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2 mb-4">
                <Hash className="w-4 h-4 text-emerald-400" /> Chave PIX
              </h2>
              {field("pixKey", "Chave PIX", "CPF, CNPJ, e-mail, telefone ou chave aleatória", <Hash className="w-3 h-3" />)}
              <p className="text-xs text-muted-foreground mt-2">Cadastre a mesma chave PIX que está na sua conta Efí Bank.</p>
            </CardContent>
          </Card>
        </div>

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

            {/* Certificate upload */}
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

            {/* How to get credentials */}
            <div className="mt-4 bg-black/20 rounded-xl p-4 border border-white/5 space-y-1.5">
              <p className="text-xs font-semibold text-white/80 mb-2">Como obter as credenciais:</p>
              {[
                "1. Acesse developers.efipay.com.br e faça login",
                "2. Vá em API → Credenciais → Criar nova aplicação",
                "3. Selecione o escopo PIX (cob.read, cob.write, pix.read)",
                "4. Copie o Client ID e Client Secret gerados",
                "5. Na aba Certificados, baixe o arquivo .p12",
              ].map((step, i) => (
                <p key={i} className="text-xs text-muted-foreground">{step}</p>
              ))}
            </div>

            <div className="flex items-center gap-3 mt-4">
              <Button onClick={() => save.mutate(form)} disabled={save.isPending} className="bg-violet-600 hover:bg-violet-700">
                <Save className="w-4 h-4 mr-2" /> Salvar Credenciais
              </Button>
              <Button variant="outline" onClick={testConnection} disabled={testingConn || !form.efiClientId || !form.efiClientSecret}
                className="border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10">
                <Zap className="w-4 h-4 mr-2" />
                {testingConn ? "Testando..." : "Testar Conexão"}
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
                  <p>Esta maquininha não possui API de integração web. No PDV, o sistema vai exibir o valor e as instruções, e você confirma se o cartão foi aprovado na maquininha física. O registro no caixa é feito automaticamente após a confirmação.</p>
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
                  <label className="text-xs text-muted-foreground mb-1 flex items-center gap-1.5">
                    <Eye className="w-3 h-3" /> Access Token (Mercado Pago)
                  </label>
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
                  <Input value={form.mercadopagoDeviceId || ""}
                    onChange={e => setForm(f => ({ ...f, mercadopagoDeviceId: e.target.value }))}
                    placeholder="PAX_A910__..." className="bg-black/30 border-white/10 text-white font-mono text-xs" />
                  <p className="text-xs text-muted-foreground mt-1">Encontre em: painel MP → Point → Meus dispositivos</p>
                </div>
                <div className="bg-black/20 rounded-xl p-4 border border-white/5 space-y-1.5">
                  <p className="text-xs font-semibold text-white/80 mb-2">Como obter as credenciais:</p>
                  {[
                    "1. Acesse mercadopago.com.br e vá em Desenvolvedores",
                    "2. Crie uma aplicação e copie o Access Token de produção",
                    "3. No painel Point, veja o ID do seu dispositivo em Meus dispositivos",
                    "4. Cole os dois campos acima e salve",
                  ].map((s, i) => <p key={i} className="text-xs text-muted-foreground">{s}</p>)}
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

        {/* Cupom Preview */}
        {(form.companyName || form.cnpj || form.address) && (
          <Card className="bg-black/20 border-white/5">
            <CardContent className="p-4">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2 mb-4">
                <FileText className="w-4 h-4 text-blue-400" /> Pré-visualização do Cupom
              </h2>
              <div className="max-w-xs mx-auto font-mono text-xs bg-black/40 border border-white/5 rounded-xl p-4 space-y-1">
                <p className="text-center text-white font-bold">{form.companyName || "NOME DA EMPRESA"}</p>
                {form.cnpj && <p className="text-center text-muted-foreground">CNPJ: {form.cnpj}</p>}
                {form.address && <p className="text-center text-muted-foreground">{form.address}{form.city ? `, ${form.city}` : ""}</p>}
                {form.phone && <p className="text-center text-muted-foreground">Tel: {form.phone}</p>}
                {form.receiptHeader && <><div className="border-t border-dashed border-white/20 my-1" /><p className="text-center text-muted-foreground text-xs">{form.receiptHeader}</p></>}
                <div className="border-t border-dashed border-white/20 my-1" />
                <p className="text-center text-white font-bold">CUPOM NÃO FISCAL</p>
                <div className="border-t border-dashed border-white/20 my-1" />
                <div className="flex justify-between text-muted-foreground"><span>Produto Exemplo</span><span>R$ 50,00</span></div>
                <div className="border-t border-dashed border-white/20 my-1" />
                <div className="flex justify-between font-bold"><span className="text-white">TOTAL</span><span className="text-emerald-400">R$ 50,00</span></div>
                {form.receiptFooter && <><div className="border-t border-dashed border-white/20 my-1" /><p className="text-center text-muted-foreground">{form.receiptFooter}</p></>}
              </div>
            </CardContent>
          </Card>
        )}

        <div className="flex justify-end">
          <Button size="lg" className={saved ? "bg-emerald-600 hover:bg-emerald-700" : "bg-violet-600 hover:bg-violet-700"}
            onClick={() => save.mutate(form)} disabled={save.isPending}>
            <Save className="w-4 h-4 mr-2" />
            {save.isPending ? "Salvando..." : saved ? "Configurações Salvas!" : "Salvar Todas as Configurações"}
          </Button>
        </div>
      </div>
    </DashboardLayout>
  );
}
