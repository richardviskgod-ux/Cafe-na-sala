import { useState, useEffect } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Settings2, Save, Building, Phone, MapPin, Mail, FileText, Hash, Clock } from "lucide-react";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await fetch(`${BASE}${path}`, { credentials: "include", ...opts });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface StoreSettings {
  companyName?: string; cnpj?: string; phone?: string; email?: string;
  address?: string; city?: string; state?: string; zipCode?: string;
  openingHours?: string; instagram?: string; website?: string;
  receiptHeader?: string; receiptFooter?: string; currency?: string;
  pixKey?: string; bankName?: string;
}

export default function ConfiguracoesDaLoja() {
  const [form, setForm] = useState<StoreSettings>({});
  const [saved, setSaved] = useState(false);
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

  const field = (key: keyof StoreSettings, label: string, placeholder: string, icon: React.ReactNode, type = "text") => (
    <div>
      <label className="text-xs text-muted-foreground mb-1 flex items-center gap-1.5">{icon}{label}</label>
      <Input type={type} value={(form[key] as string) || ""} onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}
        placeholder={placeholder} className="bg-black/30 border-white/10 text-white" />
    </div>
  );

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
            <p className="text-muted-foreground text-sm mt-1">Dados da empresa, contato e preferências do sistema</p>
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

          {/* Payment */}
          <Card className="bg-black/20 border-white/5">
            <CardContent className="p-4">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2 mb-4">
                <Hash className="w-4 h-4 text-cyan-400" /> Dados Bancários / PIX
              </h2>
              <div className="space-y-3">
                {field("pixKey", "Chave PIX", "CPF, CNPJ, e-mail ou telefone", <Hash className="w-3 h-3" />)}
                {field("bankName", "Banco", "ex: Banco do Brasil, Nubank", <Building className="w-3 h-3" />)}
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Moeda</label>
                  <select value={form.currency || "BRL"} onChange={e => setForm(f => ({ ...f, currency: e.target.value }))}
                    className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                    <option value="BRL">BRL — Real Brasileiro (R$)</option>
                    <option value="USD">USD — Dólar Americano ($)</option>
                    <option value="EUR">EUR — Euro (€)</option>
                  </select>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Preview of receipt */}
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
                <div className="flex justify-between text-muted-foreground"><span>N° Venda:</span><span>001</span></div>
                <div className="flex justify-between text-muted-foreground"><span>Produto Exemplo</span><span>R$ 50,00</span></div>
                <div className="border-t border-dashed border-white/20 my-1" />
                <div className="flex justify-between font-bold"><span className="text-white">TOTAL</span><span className="text-emerald-400">R$ 50,00</span></div>
                {form.receiptFooter && <><div className="border-t border-dashed border-white/20 my-1" /><p className="text-center text-muted-foreground">{form.receiptFooter}</p></>}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Save button bottom */}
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
