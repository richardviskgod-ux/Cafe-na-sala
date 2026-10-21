import { customFetch } from "@workspace/api-client-react";
import { useState, useEffect } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Settings, Store, Phone, Mail, Clock, Globe, Save, MapPin, MessageCircle,
  Lock, KeyRound, Shield, Loader2, Trash2, CheckCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

const WORK_DAYS_OPTIONS = [
  { key: "seg", label: "Seg" },
  { key: "ter", label: "Ter" },
  { key: "qua", label: "Qua" },
  { key: "qui", label: "Qui" },
  { key: "sex", label: "Sex" },
  { key: "sab", label: "Sáb" },
  { key: "dom", label: "Dom" },
];

const empty = {
  storeName: "",
  cnpj: "",
  address: "",
  phone: "",
  whatsapp: "",
  email: "",
  openTime: "08:00",
  closeTime: "18:00",
  workDays: "seg,ter,qua,qui,sex",
  currency: "BRL",
  timezone: "America/Sao_Paulo",
  logoUrl: "",
  welcomeMessage: "",
};

export default function Configuracoes() {
  const [form, setForm] = useState(empty);
  const [activeTab, setActiveTab] = useState<"empresa" | "horarios" | "preferencias" | "seguranca">("empresa");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // PIN state
  const [pinStep, setPinStep] = useState<"idle" | "set" | "change" | "remove">("idle");
  const [pinNew, setPinNew] = useState("");
  const [pinConfirm, setPinConfirm] = useState("");
  const [pinCurrent, setPinCurrent] = useState("");
  const [pinLoading, setPinLoading] = useState(false);

  const { data: settings } = useQuery({
    queryKey: ["settings"],
    queryFn: () => apiFetch("/api/settings"),
  });

  useEffect(() => {
    if (settings) {
      setForm({
        storeName: settings.storeName || "",
        cnpj: settings.cnpj || "",
        address: settings.address || "",
        phone: settings.phone || "",
        whatsapp: settings.whatsapp || "",
        email: settings.email || "",
        openTime: settings.openTime || "08:00",
        closeTime: settings.closeTime || "18:00",
        workDays: settings.workDays || "seg,ter,qua,qui,sex",
        currency: settings.currency || "BRL",
        timezone: settings.timezone || "America/Sao_Paulo",
        logoUrl: settings.logoUrl || "",
        welcomeMessage: settings.welcomeMessage || "",
      });
    }
  }, [settings]);

  const save = useMutation({
    mutationFn: (data: any) => apiFetch("/api/settings", {
      method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["settings"] });
      toast({ title: "Configurações salvas!", description: "Suas preferências foram atualizadas." });
    },
    onError: (e: any) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  const toggleDay = (day: string) => {
    const days = form.workDays ? form.workDays.split(",").filter(Boolean) : [];
    const updated = days.includes(day) ? days.filter(d => d !== day) : [...days, day];
    setForm(f => ({ ...f, workDays: updated.join(",") }));
  };

  const activeDays = form.workDays ? form.workDays.split(",") : [];

  return (
    <DashboardLayout>
      <div className="space-y-6 max-w-2xl mx-auto">
        {/* Header */}
        <div>
          <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
            <Settings className="w-8 h-8 text-violet-400" /> Configurações
          </h1>
          <p className="text-muted-foreground text-sm mt-1">Gerencie os dados e preferências do seu negócio</p>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 border-b border-white/10 pb-0 overflow-x-auto no-scrollbar">
          {(["empresa", "horarios", "preferencias", "seguranca"] as const).map(t => (
            <button key={t} onClick={() => setActiveTab(t)}
              className={cn("px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors whitespace-nowrap",
                activeTab === t ? "border-violet-500 text-violet-400" : "border-transparent text-muted-foreground hover:text-white")}>
              {t === "empresa" ? "Empresa" : t === "horarios" ? "Horários" : t === "preferencias" ? "Preferências" : "Segurança"}
            </button>
          ))}
        </div>

        {/* Empresa */}
        {activeTab === "empresa" && (
          <div className="space-y-4">
            <Card className="bg-black/20 border-white/10">
              <CardContent className="p-5 space-y-4">
                <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Store className="w-4 h-4 text-violet-400" /> Dados da Empresa
                </h2>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Nome do estabelecimento</label>
                  <Input value={form.storeName} onChange={e => setForm(f => ({ ...f, storeName: e.target.value }))}
                    placeholder="Coffee in the Room" className="bg-black/30 border-white/10 text-white" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">CNPJ</label>
                    <Input value={form.cnpj} onChange={e => setForm(f => ({ ...f, cnpj: e.target.value }))}
                      placeholder="00.000.000/0001-00" className="bg-black/30 border-white/10 text-white" />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">E-mail</label>
                    <div className="relative">
                      <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                      <Input value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                        placeholder="contato@empresa.com" className="pl-9 bg-black/30 border-white/10 text-white" />
                    </div>
                  </div>
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Endereço completo</label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 absolute left-3 top-3 text-muted-foreground" />
                    <textarea value={form.address} onChange={e => setForm(f => ({ ...f, address: e.target.value }))}
                      rows={2} placeholder="Rua, número, bairro, cidade - UF"
                      className="w-full pl-9 bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder:text-muted-foreground resize-none focus:outline-none focus:ring-2 focus:ring-primary/50" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">Telefone</label>
                    <div className="relative">
                      <Phone className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                      <Input value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))}
                        placeholder="(27) 9 9999-9999" className="pl-9 bg-black/30 border-white/10 text-white" />
                    </div>
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">WhatsApp</label>
                    <div className="relative">
                      <MessageCircle className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                      <Input value={form.whatsapp} onChange={e => setForm(f => ({ ...f, whatsapp: e.target.value }))}
                        placeholder="5527999999999" className="pl-9 bg-black/30 border-white/10 text-white" />
                    </div>
                  </div>
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Mensagem de boas-vindas (exibida no portal do cliente)</label>
                  <textarea value={form.welcomeMessage} onChange={e => setForm(f => ({ ...f, welcomeMessage: e.target.value }))}
                    rows={2} placeholder="Bem-vindo! Aqui você encontra os melhores cafés..."
                    className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder:text-muted-foreground resize-none focus:outline-none focus:ring-2 focus:ring-primary/50" />
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Horários */}
        {activeTab === "horarios" && (
          <div className="space-y-4">
            <Card className="bg-black/20 border-white/10">
              <CardContent className="p-5 space-y-5">
                <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Clock className="w-4 h-4 text-violet-400" /> Horário de Funcionamento
                </h2>
                <div>
                  <label className="text-xs text-muted-foreground mb-2 block">Dias de funcionamento</label>
                  <div className="flex gap-2 flex-wrap">
                    {WORK_DAYS_OPTIONS.map(d => (
                      <button key={d.key} onClick={() => toggleDay(d.key)}
                        className={cn("w-10 h-10 rounded-xl text-xs font-bold transition-all border",
                          activeDays.includes(d.key)
                            ? "bg-violet-500 border-violet-500 text-white"
                            : "bg-white/5 border-white/10 text-muted-foreground hover:border-white/20")}>
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">Abertura</label>
                    <Input type="time" value={form.openTime} onChange={e => setForm(f => ({ ...f, openTime: e.target.value }))}
                      className="bg-black/30 border-white/10 text-white" />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">Fechamento</label>
                    <Input type="time" value={form.closeTime} onChange={e => setForm(f => ({ ...f, closeTime: e.target.value }))}
                      className="bg-black/30 border-white/10 text-white" />
                  </div>
                </div>
                {form.openTime && form.closeTime && (
                  <div className="flex items-center gap-2 p-3 bg-violet-400/10 border border-violet-400/20 rounded-xl">
                    <Clock className="w-4 h-4 text-violet-400 shrink-0" />
                    <p className="text-sm text-violet-300">
                      Funcionamento: {form.openTime} às {form.closeTime}
                      {activeDays.length > 0 && ` · ${activeDays.length} dia${activeDays.length !== 1 ? "s" : ""} por semana`}
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {/* Preferências */}
        {activeTab === "preferencias" && (
          <div className="space-y-4">
            <Card className="bg-black/20 border-white/10">
              <CardContent className="p-5 space-y-4">
                <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Globe className="w-4 h-4 text-violet-400" /> Preferências do Sistema
                </h2>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">Moeda</label>
                    <select value={form.currency} onChange={e => setForm(f => ({ ...f, currency: e.target.value }))}
                      className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                      <option value="BRL">BRL — Real Brasileiro (R$)</option>
                      <option value="USD">USD — Dólar Americano ($)</option>
                      <option value="EUR">EUR — Euro (€)</option>
                      <option value="GBP">GBP — Libra Esterlina (£)</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">Fuso horário</label>
                    <select value={form.timezone} onChange={e => setForm(f => ({ ...f, timezone: e.target.value }))}
                      className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                      <option value="America/Sao_Paulo">São Paulo (UTC-3)</option>
                      <option value="America/Manaus">Manaus (UTC-4)</option>
                      <option value="America/Belem">Belém (UTC-3)</option>
                      <option value="America/Fortaleza">Fortaleza (UTC-3)</option>
                      <option value="America/Recife">Recife (UTC-3)</option>
                      <option value="America/Noronha">Noronha (UTC-2)</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">URL do Logo (opcional)</label>
                  <Input value={form.logoUrl} onChange={e => setForm(f => ({ ...f, logoUrl: e.target.value }))}
                    placeholder="https://..." className="bg-black/30 border-white/10 text-white" />
                  {form.logoUrl && (
                    <img src={form.logoUrl} alt="Logo preview" className="mt-2 h-12 object-contain rounded-lg border border-white/10" onError={e => { (e.target as HTMLImageElement).style.display = "none"; }} />
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Segurança */}
        {activeTab === "seguranca" && (
          <div className="space-y-4">
            <Card className="bg-black/20 border-white/10">
              <CardContent className="p-5 space-y-5">
                <div>
                  <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                    <Shield className="w-4 h-4 text-amber-400" /> PIN do Dono
                  </h2>
                  <p className="text-xs text-muted-foreground mt-1">
                    Defina um PIN numérico para proteger abas sensíveis e as Configurações Bancárias.
                    Qualquer funcionário que tente acessar uma aba bloqueada precisará digitar este PIN.
                  </p>
                </div>

                {/* Status */}
                <div className={cn(
                  "flex items-center gap-3 p-3 rounded-xl border",
                  settings?.hasOwnerPin
                    ? "bg-emerald-500/10 border-emerald-500/20"
                    : "bg-amber-500/10 border-amber-500/20"
                )}>
                  {settings?.hasOwnerPin
                    ? <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
                    : <Lock className="w-4 h-4 text-amber-400 shrink-0" />}
                  <p className="text-xs font-medium text-white">
                    {settings?.hasOwnerPin ? "PIN cadastrado e ativo" : "Nenhum PIN definido — abas bloqueadas ficam sem proteção real"}
                  </p>
                </div>

                {/* Actions */}
                {pinStep === "idle" && (
                  <div className="flex flex-wrap gap-2">
                    {!settings?.hasOwnerPin ? (
                      <Button onClick={() => { setPinStep("set"); setPinNew(""); setPinConfirm(""); }} className="bg-amber-600 hover:bg-amber-700">
                        <KeyRound className="w-4 h-4 mr-2" /> Definir PIN
                      </Button>
                    ) : (
                      <>
                        <Button onClick={() => { setPinStep("change"); setPinNew(""); setPinConfirm(""); setPinCurrent(""); }} variant="outline" className="border-white/10">
                          <KeyRound className="w-4 h-4 mr-2" /> Alterar PIN
                        </Button>
                        <Button onClick={() => { setPinStep("remove"); setPinCurrent(""); }} variant="outline" className="border-red-500/30 text-red-400 hover:bg-red-500/10">
                          <Trash2 className="w-4 h-4 mr-2" /> Remover PIN
                        </Button>
                      </>
                    )}
                  </div>
                )}

                {/* Set PIN form */}
                {pinStep === "set" && (
                  <div className="space-y-3 p-4 bg-black/20 rounded-xl border border-white/5">
                    <h3 className="text-xs font-semibold text-white/80">Definir novo PIN</h3>
                    <div>
                      <label className="text-xs text-muted-foreground mb-1 block">Novo PIN (4-8 dígitos)</label>
                      <Input type="password" inputMode="numeric" maxLength={8} value={pinNew}
                        onChange={e => setPinNew(e.target.value.replace(/\D/g, ""))}
                        placeholder="••••" className="bg-black/30 border-white/10 text-white text-center font-mono tracking-widest" />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground mb-1 block">Confirmar PIN</label>
                      <Input type="password" inputMode="numeric" maxLength={8} value={pinConfirm}
                        onChange={e => setPinConfirm(e.target.value.replace(/\D/g, ""))}
                        placeholder="••••" className="bg-black/30 border-white/10 text-white text-center font-mono tracking-widest" />
                    </div>
                    {pinNew && pinConfirm && pinNew !== pinConfirm && (
                      <p className="text-xs text-red-400">PINs não coincidem</p>
                    )}
                    <div className="flex gap-2">
                      <Button onClick={async () => {
                        if (pinNew !== pinConfirm || pinNew.length < 4) return;
                        setPinLoading(true);
                        try {
                          await apiFetch("/api/settings/pin/set", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pin: pinNew }) });
                          toast({ title: "PIN definido com sucesso!" });
                          queryClient.invalidateQueries({ queryKey: ["settings"] });
                          setPinStep("idle"); setPinNew(""); setPinConfirm("");
                        } catch (e: any) { toast({ title: "Erro", description: e.message, variant: "destructive" }); }
                        finally { setPinLoading(false); }
                      }} disabled={pinNew.length < 4 || pinNew !== pinConfirm || pinLoading} className="bg-amber-600 hover:bg-amber-700">
                        {pinLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <KeyRound className="w-4 h-4 mr-2" />} Salvar PIN
                      </Button>
                      <Button variant="outline" className="border-white/10" onClick={() => setPinStep("idle")}>Cancelar</Button>
                    </div>
                  </div>
                )}

                {/* Change PIN form */}
                {pinStep === "change" && (
                  <div className="space-y-3 p-4 bg-black/20 rounded-xl border border-white/5">
                    <h3 className="text-xs font-semibold text-white/80">Alterar PIN</h3>
                    <div>
                      <label className="text-xs text-muted-foreground mb-1 block">PIN atual</label>
                      <Input type="password" inputMode="numeric" maxLength={8} value={pinCurrent}
                        onChange={e => setPinCurrent(e.target.value.replace(/\D/g, ""))}
                        placeholder="••••" className="bg-black/30 border-white/10 text-white text-center font-mono tracking-widest" />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground mb-1 block">Novo PIN</label>
                      <Input type="password" inputMode="numeric" maxLength={8} value={pinNew}
                        onChange={e => setPinNew(e.target.value.replace(/\D/g, ""))}
                        placeholder="••••" className="bg-black/30 border-white/10 text-white text-center font-mono tracking-widest" />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground mb-1 block">Confirmar novo PIN</label>
                      <Input type="password" inputMode="numeric" maxLength={8} value={pinConfirm}
                        onChange={e => setPinConfirm(e.target.value.replace(/\D/g, ""))}
                        placeholder="••••" className="bg-black/30 border-white/10 text-white text-center font-mono tracking-widest" />
                    </div>
                    <div className="flex gap-2">
                      <Button onClick={async () => {
                        if (pinNew !== pinConfirm || pinNew.length < 4 || pinCurrent.length < 4) return;
                        setPinLoading(true);
                        try {
                          await apiFetch("/api/settings/pin/set", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pin: pinNew, currentPin: pinCurrent }) });
                          toast({ title: "PIN alterado com sucesso!" });
                          queryClient.invalidateQueries({ queryKey: ["settings"] });
                          setPinStep("idle"); setPinNew(""); setPinConfirm(""); setPinCurrent("");
                        } catch (e: any) { toast({ title: "Erro", description: e.message, variant: "destructive" }); }
                        finally { setPinLoading(false); }
                      }} disabled={pinCurrent.length < 4 || pinNew.length < 4 || pinNew !== pinConfirm || pinLoading} className="bg-amber-600 hover:bg-amber-700">
                        {pinLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <KeyRound className="w-4 h-4 mr-2" />} Alterar PIN
                      </Button>
                      <Button variant="outline" className="border-white/10" onClick={() => setPinStep("idle")}>Cancelar</Button>
                    </div>
                  </div>
                )}

                {/* Remove PIN form */}
                {pinStep === "remove" && (
                  <div className="space-y-3 p-4 bg-red-500/5 rounded-xl border border-red-500/20">
                    <h3 className="text-xs font-semibold text-red-400">Remover PIN</h3>
                    <p className="text-xs text-muted-foreground">Todas as abas bloqueadas ficarão sem proteção após a remoção do PIN.</p>
                    <div>
                      <label className="text-xs text-muted-foreground mb-1 block">Confirme o PIN atual</label>
                      <Input type="password" inputMode="numeric" maxLength={8} value={pinCurrent}
                        onChange={e => setPinCurrent(e.target.value.replace(/\D/g, ""))}
                        placeholder="••••" className="bg-black/30 border-white/10 text-white text-center font-mono tracking-widest" />
                    </div>
                    <div className="flex gap-2">
                      <Button onClick={async () => {
                        if (pinCurrent.length < 4) return;
                        setPinLoading(true);
                        try {
                          await apiFetch("/api/settings/pin", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pin: pinCurrent }) });
                          toast({ title: "PIN removido." });
                          queryClient.invalidateQueries({ queryKey: ["settings"] });
                          setPinStep("idle"); setPinCurrent("");
                        } catch (e: any) { toast({ title: "Erro", description: e.message, variant: "destructive" }); }
                        finally { setPinLoading(false); }
                      }} disabled={pinCurrent.length < 4 || pinLoading} className="bg-red-600 hover:bg-red-700">
                        {pinLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Trash2 className="w-4 h-4 mr-2" />} Remover PIN
                      </Button>
                      <Button variant="outline" className="border-white/10" onClick={() => setPinStep("idle")}>Cancelar</Button>
                    </div>
                  </div>
                )}

                <div className="bg-black/20 rounded-xl p-3 border border-white/5 space-y-1">
                  <p className="text-xs font-semibold text-white/70 mb-1.5">Como funciona:</p>
                  {[
                    "Defina um PIN nesta página (guarde com segurança)",
                    "No painel lateral, vá em Personalizar → Abas e clique no 🔒 de qualquer aba",
                    "Funcionários que clicarem nessa aba verão um campo de PIN",
                    "O PIN desbloqueia a aba apenas para a sessão atual (não persiste após recarregar)",
                  ].map((s, i) => <p key={i} className="text-xs text-muted-foreground">{i + 1}. {s}</p>)}
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Save button — only for tabs that use the main form */}
        {activeTab !== "seguranca" && (
          <Button className="w-full bg-violet-600 hover:bg-violet-700 text-white py-3"
            onClick={() => save.mutate(form)} disabled={save.isPending}>
            <Save className="w-4 h-4 mr-2" />
            {save.isPending ? "Salvando..." : "Salvar Configurações"}
          </Button>
        )}
      </div>
    </DashboardLayout>
  );
}
