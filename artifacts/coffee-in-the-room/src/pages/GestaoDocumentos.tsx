import { customFetch } from "@workspace/api-client-react";
import { useState, useMemo } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { FolderOpen, Plus, Trash2, Pencil, ExternalLink, Search, Download, AlertTriangle, FileText } from "lucide-react";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface Document {
  id: number; title: string; category: string; description?: string;
  url?: string; expiresAt?: string; status: string; tags?: string; createdAt: string;
}

const CATEGORIES = ["Fiscal", "Trabalhista", "Contratual", "Licença", "Certificado", "Regulatório", "Financeiro", "Interno", "Outro"];
const STATUS_CFG: Record<string, { label: string; color: string; bg: string }> = {
  active: { label: "Ativo", color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20" },
  expiring: { label: "Vencendo", color: "text-orange-400", bg: "bg-orange-400/10 border-orange-400/20" },
  expired: { label: "Vencido", color: "text-red-400", bg: "bg-red-400/10 border-red-400/20" },
  archived: { label: "Arquivado", color: "text-muted-foreground", bg: "bg-white/5 border-white/10" },
};

const emptyForm = { title: "", category: "Fiscal", description: "", url: "", expiresAt: "", status: "active", tags: "" };

export default function GestaoDocumentos() {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Document | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [search, setSearch] = useState("");
  const [filterCat, setFilterCat] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: documents = [] } = useQuery<Document[]>({
    queryKey: ["documents"], queryFn: () => apiFetch("/api/documents"), retry: false, initialData: [],
  });

  const create = useMutation({
    mutationFn: (data: any) => apiFetch("/api/documents", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["documents"] }); toast({ title: "Documento cadastrado!" }); setOpen(false); setForm(emptyForm); },
    onError: () => toast({ title: "Erro ao cadastrar documento", variant: "destructive" }),
  });

  const save = useMutation({
    mutationFn: (data: any) => apiFetch(`/api/documents/${editing!.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["documents"] }); toast({ title: "Documento atualizado!" }); setOpen(false); setEditing(null); setForm(emptyForm); },
  });

  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/documents/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["documents"] }),
  });

  const today = new Date().toISOString().substring(0, 10);
  const in30 = new Date(Date.now() + 30 * 86400000).toISOString().substring(0, 10);
  const in90 = new Date(Date.now() + 90 * 86400000).toISOString().substring(0, 10);

  // Auto-compute status based on expiry
  const docsWithStatus = useMemo(() => (documents as Document[]).map(d => {
    let status = d.status;
    if (d.expiresAt) {
      if (d.expiresAt < today) status = "expired";
      else if (d.expiresAt <= in30) status = "expiring";
    }
    return { ...d, computedStatus: status };
  }), [documents, today, in30]);

  const filtered = useMemo(() => docsWithStatus.filter(d => {
    if (filterCat !== "all" && d.category !== filterCat) return false;
    if (filterStatus !== "all" && d.computedStatus !== filterStatus) return false;
    if (search && !d.title.toLowerCase().includes(search.toLowerCase()) && !d.category.toLowerCase().includes(search.toLowerCase()) && !(d.tags || "").toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  }).sort((a, b) => {
    if (a.expiresAt && b.expiresAt) return a.expiresAt.localeCompare(b.expiresAt);
    if (a.expiresAt) return -1;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  }), [docsWithStatus, filterCat, filterStatus, search]);

  const expiring = docsWithStatus.filter(d => d.computedStatus === "expiring").length;
  const expired = docsWithStatus.filter(d => d.computedStatus === "expired").length;

  function openCreate() { setEditing(null); setForm(emptyForm); setOpen(true); }
  function openEdit(d: Document) {
    setEditing(d);
    setForm({ title: d.title, category: d.category, description: d.description || "", url: d.url || "", expiresAt: d.expiresAt || "", status: d.status, tags: d.tags || "" });
    setOpen(true);
  }

  function exportCSV() {
    const rows = [["Título", "Categoria", "Status", "Vencimento", "Tags", "Link"],
      ...filtered.map(d => [d.title, d.category, STATUS_CFG[d.computedStatus]?.label || d.computedStatus, d.expiresAt || "", d.tags || "", d.url || ""])];
    const blob = new Blob([rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "documentos.csv"; a.click();
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <FolderOpen className="w-8 h-8 text-teal-400" /> Gestão de Documentos
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Controle documentos, licenças e certificados do negócio</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" className="border-white/10 text-muted-foreground" onClick={exportCSV}><Download className="w-4 h-4 mr-2" /> CSV</Button>
            <Button onClick={openCreate} className="bg-teal-600 hover:bg-teal-700"><Plus className="w-4 h-4 mr-2" /> Novo Documento</Button>
          </div>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: "Total", value: docsWithStatus.length, color: "text-teal-400", bg: "bg-teal-400/10 border-teal-400/20" },
            { label: "Ativos", value: docsWithStatus.filter(d => d.computedStatus === "active").length, color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20" },
            { label: "Vencendo", value: expiring, color: "text-orange-400", bg: "bg-orange-400/10 border-orange-400/20" },
            { label: "Vencidos", value: expired, color: "text-red-400", bg: "bg-red-400/10 border-red-400/20" },
          ].map(k => (
            <Card key={k.label} className={`border ${k.bg}`}>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">{k.label}</p>
                <p className={cn("text-2xl font-bold", k.color)}>{k.value}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Alerts */}
        {(expiring > 0 || expired > 0) && (
          <Card className="bg-red-500/5 border-red-500/20">
            <CardContent className="p-3">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-red-400 font-semibold text-sm">Documentos que precisam de atenção</p>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {docsWithStatus.filter(d => d.computedStatus === "expired" || d.computedStatus === "expiring").slice(0, 6).map(d => {
                      const daysLeft = d.expiresAt ? Math.ceil((new Date(d.expiresAt).getTime() - Date.now()) / 86400000) : null;
                      return (
                        <span key={d.id} className={cn("text-xs px-2 py-0.5 rounded-full border", d.computedStatus === "expired" ? "text-red-400 bg-red-400/10 border-red-400/20" : "text-orange-400 bg-orange-400/10 border-orange-400/20")}>
                          {d.title} {daysLeft !== null ? (daysLeft < 0 ? `(${Math.abs(daysLeft)}d vencido)` : `(${daysLeft}d)`) : ""}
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
            <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar documento..." className="bg-black/30 border-white/10 text-white pl-9 h-8 text-sm" />
          </div>
          <select value={filterCat} onChange={e => setFilterCat(e.target.value)} className="bg-black/30 border border-white/10 rounded-lg px-2 py-1 text-xs text-white h-8">
            <option value="all">Todas categorias</option>
            {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <div className="flex gap-2">
            {[["all", "Todos"], ["active", "Ativos"], ["expiring", "Vencendo"], ["expired", "Vencidos"], ["archived", "Arquivados"]].map(([k, v]) => (
              <Button key={k} size="sm" variant={filterStatus === k ? "default" : "outline"} className={cn("h-7 text-xs", filterStatus !== k ? "border-white/10 text-muted-foreground" : "")} onClick={() => setFilterStatus(k)}>{v}</Button>
            ))}
          </div>
        </div>

        {/* Documents grid */}
        {filtered.length === 0 ? (
          <Card className="bg-black/20 border-white/5">
            <CardContent className="py-12 text-center text-muted-foreground">
              <FolderOpen className="w-12 h-12 mx-auto mb-3 opacity-20" />
              <p>Nenhum documento encontrado.</p>
              <Button size="sm" className="mt-3 bg-teal-600 hover:bg-teal-700" onClick={openCreate}><Plus className="w-3.5 h-3.5 mr-1" /> Adicionar Documento</Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {filtered.map(d => {
              const cfg = STATUS_CFG[d.computedStatus] || STATUS_CFG.active;
              const daysLeft = d.expiresAt ? Math.ceil((new Date(d.expiresAt).getTime() - Date.now()) / 86400000) : null;
              return (
                <Card key={d.id} className={cn("border transition-colors hover:border-white/10", d.computedStatus === "expired" ? "border-red-500/30 bg-red-500/5" : d.computedStatus === "expiring" ? "border-orange-500/30 bg-orange-500/5" : "border-white/5 bg-black/20")}>
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex-1 min-w-0 pr-2">
                        <div className="flex items-center gap-2 mb-1">
                          <FileText className={cn("w-4 h-4 shrink-0", cfg.color)} />
                          <p className="text-white font-semibold text-sm line-clamp-1">{d.title}</p>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={cn("text-xs px-1.5 py-0 rounded-full border", cfg.bg, cfg.color)}>{cfg.label}</span>
                          <span className="text-xs text-muted-foreground">{d.category}</span>
                        </div>
                      </div>
                      <div className="flex gap-1 shrink-0">
                        <Button size="icon" variant="ghost" className="h-6 w-6 text-muted-foreground hover:text-white" onClick={() => openEdit(d)}><Pencil className="w-3 h-3" /></Button>
                        <Button size="icon" variant="ghost" className="h-6 w-6 text-muted-foreground hover:text-red-400" onClick={() => remove.mutate(d.id)}><Trash2 className="w-3 h-3" /></Button>
                      </div>
                    </div>
                    {d.description && <p className="text-xs text-muted-foreground line-clamp-2 mb-2">{d.description}</p>}
                    <div className="space-y-1 text-xs">
                      {d.expiresAt && (
                        <div className={cn("flex items-center justify-between", daysLeft !== null && daysLeft <= 30 ? cfg.color : "")}>
                          <span className="text-muted-foreground">Vencimento</span>
                          <span className="font-medium">{new Date(d.expiresAt + "T12:00:00").toLocaleDateString("pt-BR")}
                            {daysLeft !== null && <span className="ml-1 text-xs">({daysLeft < 0 ? `${Math.abs(daysLeft)}d vencido` : `${daysLeft}d`})</span>}
                          </span>
                        </div>
                      )}
                      {d.tags && (
                        <div className="flex flex-wrap gap-1 mt-2">
                          {d.tags.split(",").map(t => t.trim()).filter(Boolean).map(tag => (
                            <span key={tag} className="text-xs px-1.5 py-0 rounded-full bg-white/5 border border-white/10 text-muted-foreground">{tag}</span>
                          ))}
                        </div>
                      )}
                    </div>
                    {d.url && (
                      <a href={d.url} target="_blank" rel="noreferrer"
                        className="mt-3 flex items-center gap-1 text-xs text-teal-400 hover:underline">
                        <ExternalLink className="w-3 h-3" /> Acessar Documento
                      </a>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <Dialog open={open} onOpenChange={v => { setOpen(v); if (!v) { setEditing(null); setForm(emptyForm); } }}>
        <DialogContent className="bg-zinc-900 border-white/10">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2"><FolderOpen className="w-5 h-5 text-teal-400" /> {editing ? "Editar" : "Novo"} Documento</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-2">
            <div><label className="text-xs text-muted-foreground mb-1 block">Título *</label>
              <Input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder="ex: Alvará de Funcionamento 2025..." className="bg-black/30 border-white/10 text-white" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="text-xs text-muted-foreground mb-1 block">Categoria</label>
                <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                  {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div><label className="text-xs text-muted-foreground mb-1 block">Status</label>
                <select value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value }))} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                  {Object.entries(STATUS_CFG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
              </div>
            </div>
            <div><label className="text-xs text-muted-foreground mb-1 block">Descrição</label>
              <textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} rows={2}
                className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white resize-none" placeholder="Detalhes do documento..." />
            </div>
            <div><label className="text-xs text-muted-foreground mb-1 block">Link/URL</label>
              <Input value={form.url} onChange={e => setForm(f => ({ ...f, url: e.target.value }))} placeholder="https://drive.google.com/..." className="bg-black/30 border-white/10 text-white" />
            </div>
            <div><label className="text-xs text-muted-foreground mb-1 block">Vencimento</label>
              <Input type="date" value={form.expiresAt} onChange={e => setForm(f => ({ ...f, expiresAt: e.target.value }))} className="bg-black/30 border-white/10 text-white" />
            </div>
            <div><label className="text-xs text-muted-foreground mb-1 block">Tags (separadas por vírgula)</label>
              <Input value={form.tags} onChange={e => setForm(f => ({ ...f, tags: e.target.value }))} placeholder="ex: prefeitura, 2025, renovação" className="bg-black/30 border-white/10 text-white" />
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1 border-white/10 text-muted-foreground" onClick={() => { setOpen(false); setEditing(null); setForm(emptyForm); }}>Cancelar</Button>
              <Button className="flex-1 bg-teal-600 hover:bg-teal-700" disabled={!form.title}
                onClick={() => editing ? save.mutate({ ...form, expiresAt: form.expiresAt || null }) : create.mutate({ ...form, expiresAt: form.expiresAt || null })}>
                {editing ? "Salvar" : "Cadastrar"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
