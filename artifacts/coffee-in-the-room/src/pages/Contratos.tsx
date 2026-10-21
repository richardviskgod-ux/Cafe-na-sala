import { customFetch } from "@workspace/api-client-react";
import { useState, useMemo } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useListClients } from "@workspace/api-client-react";
import { FileSignature, Plus, Trash2, Pencil, AlertTriangle, CheckCircle, Download, Search, Eye } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface Contract {
  id: number; clientId?: number; clientName: string; title: string;
  description?: string; value: number; startDate: string; endDate: string;
  status: string; renewalAlert: boolean; notes?: string; createdAt: string;
}

const STATUS_CFG: Record<string, { label: string; color: string; bg: string }> = {
  active: { label: "Ativo", color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20" },
  pending: { label: "Pendente", color: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/20" },
  expired: { label: "Expirado", color: "text-red-400", bg: "bg-red-400/10 border-red-400/20" },
  cancelled: { label: "Cancelado", color: "text-muted-foreground", bg: "bg-white/5 border-white/10" },
  renewed: { label: "Renovado", color: "text-blue-400", bg: "bg-blue-400/10 border-blue-400/20" },
};

const emptyForm = { clientId: "", clientName: "", title: "", description: "", value: "", startDate: "", endDate: "", status: "pending", renewalAlert: true, notes: "" };

export default function Contratos() {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Contract | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [viewing, setViewing] = useState<Contract | null>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: clients = [] } = useListClients();
  const { data: contracts = [] } = useQuery<Contract[]>({
    queryKey: ["contracts"], queryFn: () => apiFetch("/api/contracts"), retry: false, initialData: [],
  });

  const create = useMutation({
    mutationFn: (data: any) => apiFetch("/api/contracts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["contracts"] }); toast({ title: "Contrato criado!" }); setOpen(false); setForm(emptyForm); },
    onError: () => toast({ title: "Erro ao criar contrato", variant: "destructive" }),
  });

  const save = useMutation({
    mutationFn: (data: any) => apiFetch(`/api/contracts/${editing!.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["contracts"] }); toast({ title: "Contrato atualizado!" }); setOpen(false); setEditing(null); setForm(emptyForm); },
  });

  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/contracts/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["contracts"] }),
  });

  const today = new Date().toISOString().substring(0, 10);
  const in30 = new Date(Date.now() + 30 * 86400000).toISOString().substring(0, 10);

  const filtered = useMemo(() => (contracts as Contract[]).filter(c => {
    if (filterStatus !== "all" && c.status !== filterStatus) return false;
    if (search && !c.clientName.toLowerCase().includes(search.toLowerCase()) && !c.title.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  }).sort((a, b) => a.endDate.localeCompare(b.endDate)), [contracts, filterStatus, search]);

  const expiringContracts = (contracts as Contract[]).filter(c => c.status === "active" && c.endDate >= today && c.endDate <= in30);
  const totalValue = (contracts as Contract[]).filter(c => c.status === "active").reduce((a, c) => a + c.value, 0);

  function openCreate() { setEditing(null); setForm(emptyForm); setOpen(true); }
  function openEdit(c: Contract) {
    setEditing(c);
    setForm({ clientId: c.clientId?.toString() || "", clientName: c.clientName, title: c.title, description: c.description || "", value: c.value.toString(), startDate: c.startDate, endDate: c.endDate, status: c.status, renewalAlert: c.renewalAlert, notes: c.notes || "" });
    setOpen(true);
  }

  function exportCSV() {
    const rows = [["Cliente", "Título", "Valor", "Início", "Fim", "Status"],
      ...(contracts as Contract[]).map(c => [c.clientName, c.title, c.value.toFixed(2), c.startDate, c.endDate, STATUS_CFG[c.status]?.label || c.status])];
    const blob = new Blob([rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "contratos.csv"; a.click();
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <FileSignature className="w-8 h-8 text-sky-400" /> Contratos
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Gerencie contratos com clientes e fornecedores</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" className="border-white/10 text-muted-foreground" onClick={exportCSV}><Download className="w-4 h-4 mr-2" /> CSV</Button>
            <Button onClick={openCreate} className="bg-sky-600 hover:bg-sky-700"><Plus className="w-4 h-4 mr-2" /> Novo Contrato</Button>
          </div>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Card className="bg-black/20 border-white/5"><CardContent className="p-4"><p className="text-xs text-muted-foreground">Total</p><p className="text-2xl font-bold text-sky-400">{(contracts as Contract[]).length}</p></CardContent></Card>
          <Card className="bg-emerald-500/5 border-emerald-500/20"><CardContent className="p-4"><p className="text-xs text-muted-foreground">Ativos</p><p className="text-2xl font-bold text-emerald-400">{(contracts as Contract[]).filter(c => c.status === "active").length}</p></CardContent></Card>
          <Card className="bg-blue-500/5 border-blue-500/20"><CardContent className="p-4"><p className="text-xs text-muted-foreground">Valor em Contratos</p><p className="text-lg font-bold text-blue-400">{formatCurrency(totalValue)}</p></CardContent></Card>
          <Card className={cn("border", expiringContracts.length > 0 ? "bg-orange-500/5 border-orange-500/20" : "bg-black/20 border-white/5")}>
            <CardContent className="p-4"><p className="text-xs text-muted-foreground">Vencendo em 30 dias</p><p className={cn("text-2xl font-bold", expiringContracts.length > 0 ? "text-orange-400" : "text-white")}>{expiringContracts.length}</p></CardContent>
          </Card>
        </div>

        {/* Alerts */}
        {expiringContracts.length > 0 && (
          <Card className="bg-orange-500/5 border-orange-500/20">
            <CardContent className="p-3">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-orange-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-orange-400 font-semibold text-sm">Contratos vencendo em breve</p>
                  <div className="flex flex-wrap gap-2 mt-1.5">
                    {expiringContracts.map(c => {
                      const daysLeft = Math.ceil((new Date(c.endDate).getTime() - Date.now()) / 86400000);
                      return (
                        <span key={c.id} className="text-xs px-2 py-0.5 rounded-full bg-orange-400/10 border border-orange-400/20 text-orange-300">
                          {c.clientName} — {c.title} ({daysLeft}d)
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Filters */}
        <div className="flex gap-3 flex-wrap items-center">
          <div className="relative flex-1 max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar contrato..." className="bg-black/30 border-white/10 text-white pl-9 h-8 text-sm" />
          </div>
          <div className="flex gap-2">
            {[["all", "Todos"], ["active", "Ativos"], ["pending", "Pendentes"], ["expired", "Expirados"], ["cancelled", "Cancelados"]].map(([k, v]) => (
              <Button key={k} size="sm" variant={filterStatus === k ? "default" : "outline"} className={cn("h-7 text-xs", filterStatus !== k ? "border-white/10 text-muted-foreground" : "")} onClick={() => setFilterStatus(k)}>{v}</Button>
            ))}
          </div>
        </div>

        {/* Contracts table */}
        <Card className="bg-black/20 border-white/5">
          <CardContent className="p-4">
            {filtered.length === 0 ? (
              <div className="py-10 text-center text-muted-foreground">
                <FileSignature className="w-12 h-12 mx-auto mb-3 opacity-20" />
                <p>Nenhum contrato encontrado.</p>
                <Button size="sm" className="mt-3 bg-sky-600 hover:bg-sky-700" onClick={openCreate}><Plus className="w-3.5 h-3.5 mr-1" /> Criar Contrato</Button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b border-white/10">
                    <tr>{["Cliente", "Título", "Valor", "Início", "Término", "Status", "Ações"].map(h => (
                      <th key={h} className="text-left py-2 px-3 text-xs text-muted-foreground font-medium">{h}</th>
                    ))}</tr>
                  </thead>
                  <tbody>
                    {filtered.map(c => {
                      const cfg = STATUS_CFG[c.status] || STATUS_CFG.pending;
                      const daysLeft = Math.ceil((new Date(c.endDate).getTime() - Date.now()) / 86400000);
                      const isExpiring = c.status === "active" && daysLeft <= 30 && daysLeft > 0;
                      return (
                        <tr key={c.id} className={cn("border-b border-white/5 hover:bg-white/3 transition-colors", isExpiring ? "bg-orange-500/3" : "")}>
                          <td className="py-2 px-3 text-white text-xs font-medium">{c.clientName}</td>
                          <td className="py-2 px-3">
                            <p className="text-white text-xs">{c.title}</p>
                            {isExpiring && <p className="text-orange-400 text-xs">Vence em {daysLeft}d!</p>}
                          </td>
                          <td className="py-2 px-3 text-blue-400 text-xs font-bold">{c.value > 0 ? formatCurrency(c.value) : "–"}</td>
                          <td className="py-2 px-3 text-muted-foreground text-xs">{new Date(c.startDate + "T12:00:00").toLocaleDateString("pt-BR")}</td>
                          <td className="py-2 px-3 text-muted-foreground text-xs">{new Date(c.endDate + "T12:00:00").toLocaleDateString("pt-BR")}</td>
                          <td className="py-2 px-3"><span className={cn("text-xs px-1.5 py-0.5 rounded-full border", cfg.bg, cfg.color)}>{cfg.label}</span></td>
                          <td className="py-2 px-3">
                            <div className="flex gap-1">
                              <Button size="icon" variant="ghost" className="h-6 w-6 text-muted-foreground hover:text-sky-400" onClick={() => setViewing(c)}><Eye className="w-3 h-3" /></Button>
                              <Button size="icon" variant="ghost" className="h-6 w-6 text-muted-foreground hover:text-white" onClick={() => openEdit(c)}><Pencil className="w-3 h-3" /></Button>
                              <Button size="icon" variant="ghost" className="h-6 w-6 text-muted-foreground hover:text-red-400" onClick={() => remove.mutate(c.id)}><Trash2 className="w-3 h-3" /></Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* View dialog */}
      {viewing && (
        <Dialog open={!!viewing} onOpenChange={() => setViewing(null)}>
          <DialogContent className="bg-zinc-900 border-white/10">
            <DialogHeader>
              <DialogTitle className="text-white flex items-center gap-2"><FileSignature className="w-5 h-5 text-sky-400" /> {viewing.title}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3 pt-2">
              {[["Cliente", viewing.clientName], ["Status", STATUS_CFG[viewing.status]?.label], ["Valor", formatCurrency(viewing.value)], ["Início", new Date(viewing.startDate + "T12:00:00").toLocaleDateString("pt-BR")], ["Término", new Date(viewing.endDate + "T12:00:00").toLocaleDateString("pt-BR")]].map(([k, v]) => (
                <div key={k} className="flex justify-between text-sm border-b border-white/5 pb-2">
                  <span className="text-muted-foreground">{k}</span>
                  <span className="text-white font-medium">{v}</span>
                </div>
              ))}
              {viewing.description && <div className="text-sm"><span className="text-muted-foreground block mb-1">Descrição</span><p className="text-white">{viewing.description}</p></div>}
              {viewing.notes && <div className="text-sm"><span className="text-muted-foreground block mb-1">Observações</span><p className="text-muted-foreground italic">{viewing.notes}</p></div>}
              <Button className="w-full bg-sky-600 hover:bg-sky-700" onClick={() => { setViewing(null); openEdit(viewing); }}>
                <Pencil className="w-4 h-4 mr-2" /> Editar Contrato
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Create/Edit dialog */}
      <Dialog open={open} onOpenChange={v => { setOpen(v); if (!v) { setEditing(null); setForm(emptyForm); } }}>
        <DialogContent className="bg-zinc-900 border-white/10 max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <FileSignature className="w-5 h-5 text-sky-400" /> {editing ? "Editar" : "Novo"} Contrato
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-2">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Cliente</label>
              <select value={form.clientId} onChange={e => {
                const id = e.target.value; const c = (clients as any[]).find(x => x.id.toString() === id);
                setForm(f => ({ ...f, clientId: id, clientName: c?.name || f.clientName }));
              }} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                <option value="">Selecionar cliente...</option>
                {(clients as any[]).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Nome do Cliente *</label>
              <Input value={form.clientName} onChange={e => setForm(f => ({ ...f, clientName: e.target.value }))} placeholder="Nome do cliente/fornecedor..." className="bg-black/30 border-white/10 text-white" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Título do Contrato *</label>
              <Input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder="ex: Contrato de Fornecimento Mensal..." className="bg-black/30 border-white/10 text-white" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Descrição</label>
              <textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} rows={2}
                className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white resize-none" placeholder="Detalhes do contrato..." />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Valor (R$)</label>
              <Input type="number" value={form.value} onChange={e => setForm(f => ({ ...f, value: e.target.value }))} placeholder="0,00" className="bg-black/30 border-white/10 text-white" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Início *</label>
                <Input type="date" value={form.startDate} onChange={e => setForm(f => ({ ...f, startDate: e.target.value }))} className="bg-black/30 border-white/10 text-white" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Término *</label>
                <Input type="date" value={form.endDate} onChange={e => setForm(f => ({ ...f, endDate: e.target.value }))} className="bg-black/30 border-white/10 text-white" />
              </div>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Status</label>
              <select value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value }))} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                {Object.entries(STATUS_CFG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Observações</label>
              <textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2}
                className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white resize-none" placeholder="Notas adicionais..." />
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1 border-white/10 text-muted-foreground" onClick={() => { setOpen(false); setEditing(null); setForm(emptyForm); }}>Cancelar</Button>
              <Button className="flex-1 bg-sky-600 hover:bg-sky-700" disabled={!form.clientName || !form.title || !form.startDate || !form.endDate}
                onClick={() => {
                  const data = { ...form, clientId: form.clientId ? parseInt(form.clientId) : null, value: parseFloat(form.value) || 0 };
                  editing ? save.mutate(data) : create.mutate(data);
                }}>
                {editing ? "Salvar" : "Criar Contrato"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
