import { customFetch } from "@workspace/api-client-react";
import { useState, useMemo } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Truck, Plus, Trash2, Pencil, Search, Download, Phone, Mail, ExternalLink, Star, Package } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface Supplier {
  id: number; name: string; cnpj?: string; category?: string; contact?: string;
  email?: string; phone?: string; address?: string; website?: string;
  paymentTerms?: string; leadTimeDays?: number; rating?: number;
  totalOrders: number; totalSpent: number; status: string; notes?: string; createdAt: string;
}

const CATEGORIES = ["Café e Grãos", "Embalagens", "Equipamentos", "Manutenção", "Limpeza", "TI", "Marketing", "Logística", "Outros"];

const emptyForm = {
  name: "", cnpj: "", category: "Café e Grãos", contact: "", email: "", phone: "",
  address: "", website: "", paymentTerms: "", leadTimeDays: "3", rating: "5",
  totalOrders: "0", totalSpent: "0", status: "active", notes: ""
};

export default function GestaoFornecedores() {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [search, setSearch] = useState("");
  const [filterCat, setFilterCat] = useState("all");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: suppliers = [] } = useQuery<Supplier[]>({
    queryKey: ["suppliers-mgmt"], queryFn: () => apiFetch("/api/suppliers"), retry: false, initialData: [],
  });

  const create = useMutation({
    mutationFn: (data: any) => apiFetch("/api/suppliers", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["suppliers-mgmt"] }); toast({ title: "Fornecedor cadastrado!" }); setOpen(false); setForm(emptyForm); },
    onError: () => toast({ title: "Erro ao cadastrar fornecedor", variant: "destructive" }),
  });

  const save = useMutation({
    mutationFn: (data: any) => apiFetch(`/api/suppliers/${editing!.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["suppliers-mgmt"] }); toast({ title: "Fornecedor atualizado!" }); setOpen(false); setEditing(null); setForm(emptyForm); },
  });

  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/suppliers/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["suppliers-mgmt"] }),
  });

  const filtered = useMemo(() => (suppliers as Supplier[]).filter(s => {
    if (filterCat !== "all" && s.category !== filterCat) return false;
    if (search && !s.name.toLowerCase().includes(search.toLowerCase()) && !(s.contact || "").toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  }).sort((a, b) => (b.rating || 0) - (a.rating || 0)), [suppliers, search, filterCat]);

  const stats = useMemo(() => ({
    total: (suppliers as Supplier[]).length,
    active: (suppliers as Supplier[]).filter(s => s.status === "active").length,
    totalSpent: (suppliers as Supplier[]).reduce((a, s) => a + s.totalSpent, 0),
    avgRating: (suppliers as Supplier[]).length > 0 ? (suppliers as Supplier[]).reduce((a, s) => a + (s.rating || 0), 0) / (suppliers as Supplier[]).length : 0,
  }), [suppliers]);

  function openCreate() { setEditing(null); setForm(emptyForm); setOpen(true); }
  function openEdit(s: Supplier) {
    setEditing(s);
    setForm({
      name: s.name, cnpj: s.cnpj || "", category: s.category || "Outros", contact: s.contact || "",
      email: s.email || "", phone: s.phone || "", address: s.address || "", website: s.website || "",
      paymentTerms: s.paymentTerms || "", leadTimeDays: (s.leadTimeDays || 3).toString(),
      rating: (s.rating || 5).toString(), totalOrders: s.totalOrders.toString(),
      totalSpent: s.totalSpent.toString(), status: s.status, notes: s.notes || ""
    });
    setOpen(true);
  }

  function exportCSV() {
    const rows = [["Nome", "CNPJ", "Categoria", "Contato", "Email", "Telefone", "Avaliação", "Total Gasto", "Status"],
      ...filtered.map(s => [s.name, s.cnpj || "", s.category || "", s.contact || "", s.email || "", s.phone || "", s.rating || "", s.totalSpent.toFixed(2), s.status])];
    const blob = new Blob([rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "fornecedores.csv"; a.click();
  }

  const categories = ["all", ...CATEGORIES];

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <Truck className="w-8 h-8 text-orange-400" /> Gestão de Fornecedores
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Cadastro completo de fornecedores e parceiros</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" className="border-white/10 text-muted-foreground" onClick={exportCSV}><Download className="w-4 h-4 mr-2" /> CSV</Button>
            <Button onClick={openCreate} className="bg-orange-600 hover:bg-orange-700"><Plus className="w-4 h-4 mr-2" /> Novo Fornecedor</Button>
          </div>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: "Total", value: stats.total, color: "text-orange-400", bg: "bg-orange-400/10 border-orange-400/20" },
            { label: "Ativos", value: stats.active, color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20" },
            { label: "Total Gasto", value: formatCurrency(stats.totalSpent), color: "text-red-400", bg: "bg-red-400/10 border-red-400/20" },
            { label: "Avaliação Média", value: `${stats.avgRating.toFixed(1)} ★`, color: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/20" },
          ].map(k => (
            <Card key={k.label} className={`border ${k.bg}`}>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">{k.label}</p>
                <p className={cn("text-xl font-bold", k.color)}>{k.value}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Filters */}
        <div className="flex gap-3 flex-wrap items-center">
          <div className="relative flex-1 max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar fornecedor..." className="bg-black/30 border-white/10 text-white pl-9 h-8 text-sm" />
          </div>
          <div className="flex gap-2 flex-wrap">
            {["all", ...CATEGORIES.slice(0, 5)].map(c => (
              <Button key={c} size="sm" variant={filterCat === c ? "default" : "outline"} className={cn("h-7 text-xs", filterCat !== c ? "border-white/10 text-muted-foreground" : "")} onClick={() => setFilterCat(c)}>
                {c === "all" ? "Todos" : c}
              </Button>
            ))}
          </div>
        </div>

        {/* Suppliers grid */}
        {filtered.length === 0 ? (
          <Card className="bg-black/20 border-white/5">
            <CardContent className="py-12 text-center text-muted-foreground">
              <Truck className="w-12 h-12 mx-auto mb-3 opacity-20" />
              <p>Nenhum fornecedor encontrado.</p>
              <Button size="sm" className="mt-3 bg-orange-600 hover:bg-orange-700" onClick={openCreate}><Plus className="w-3.5 h-3.5 mr-1" /> Adicionar</Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {filtered.map(s => (
              <Card key={s.id} className="border border-white/5 bg-black/20 hover:border-white/10 transition-colors">
                <CardContent className="p-4">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex-1 min-w-0 pr-2">
                      <p className="text-white font-semibold truncate">{s.name}</p>
                      <div className="flex items-center gap-2 mt-1">
                        {s.category && <span className="text-xs px-1.5 py-0.5 rounded-full bg-orange-400/10 border border-orange-400/20 text-orange-400">{s.category}</span>}
                        <span className={cn("text-xs", s.status === "active" ? "text-emerald-400" : "text-muted-foreground")}>{s.status === "active" ? "Ativo" : "Inativo"}</span>
                      </div>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-white" onClick={() => openEdit(s)}><Pencil className="w-3.5 h-3.5" /></Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-red-400" onClick={() => remove.mutate(s.id)}><Trash2 className="w-3.5 h-3.5" /></Button>
                    </div>
                  </div>
                  <div className="space-y-1.5 text-xs">
                    {s.contact && <div className="flex items-center gap-1.5 text-muted-foreground"><Package className="w-3 h-3 shrink-0" /><span className="truncate">{s.contact}</span></div>}
                    {s.phone && <a href={`tel:${s.phone}`} className="flex items-center gap-1.5 text-muted-foreground hover:text-white"><Phone className="w-3 h-3 shrink-0" />{s.phone}</a>}
                    {s.email && <a href={`mailto:${s.email}`} className="flex items-center gap-1.5 text-muted-foreground hover:text-white"><Mail className="w-3 h-3 shrink-0" /><span className="truncate">{s.email}</span></a>}
                    {s.website && <a href={s.website} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-blue-400 hover:underline"><ExternalLink className="w-3 h-3 shrink-0" /><span className="truncate">{s.website}</span></a>}
                    <div className="border-t border-white/5 pt-2 mt-2 grid grid-cols-3 gap-2">
                      <div>
                        <p className="text-muted-foreground">Prazo</p>
                        <p className="text-white">{s.leadTimeDays || "–"}d</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Pedidos</p>
                        <p className="text-white">{s.totalOrders}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Avaliação</p>
                        <p className="text-yellow-400 flex items-center gap-0.5">{s.rating || "–"}<Star className="w-2.5 h-2.5" /></p>
                      </div>
                    </div>
                    {s.totalSpent > 0 && (
                      <div className="flex justify-between pt-1">
                        <span className="text-muted-foreground">Total Gasto</span>
                        <span className="text-orange-400 font-bold">{formatCurrency(s.totalSpent)}</span>
                      </div>
                    )}
                    {s.paymentTerms && <p className="text-muted-foreground italic">{s.paymentTerms}</p>}
                  </div>
                  {s.notes && <p className="text-xs text-muted-foreground mt-2 italic line-clamp-2">{s.notes}</p>}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      <Dialog open={open} onOpenChange={v => { setOpen(v); if (!v) { setEditing(null); setForm(emptyForm); } }}>
        <DialogContent className="bg-zinc-900 border-white/10 max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2"><Truck className="w-5 h-5 text-orange-400" /> {editing ? "Editar" : "Novo"} Fornecedor</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2"><label className="text-xs text-muted-foreground mb-1 block">Nome *</label>
                <Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Razão social ou nome..." className="bg-black/30 border-white/10 text-white" />
              </div>
              <div><label className="text-xs text-muted-foreground mb-1 block">CNPJ</label>
                <Input value={form.cnpj} onChange={e => setForm(f => ({ ...f, cnpj: e.target.value }))} placeholder="00.000.000/0000-00" className="bg-black/30 border-white/10 text-white" />
              </div>
              <div><label className="text-xs text-muted-foreground mb-1 block">Categoria</label>
                <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                  {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div><label className="text-xs text-muted-foreground mb-1 block">Contato</label>
                <Input value={form.contact} onChange={e => setForm(f => ({ ...f, contact: e.target.value }))} placeholder="Nome do vendedor..." className="bg-black/30 border-white/10 text-white" />
              </div>
              <div><label className="text-xs text-muted-foreground mb-1 block">Telefone</label>
                <Input value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} placeholder="(27) 99999-9999" className="bg-black/30 border-white/10 text-white" />
              </div>
              <div className="col-span-2"><label className="text-xs text-muted-foreground mb-1 block">Email</label>
                <Input type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} placeholder="email@fornecedor.com" className="bg-black/30 border-white/10 text-white" />
              </div>
              <div className="col-span-2"><label className="text-xs text-muted-foreground mb-1 block">Website</label>
                <Input value={form.website} onChange={e => setForm(f => ({ ...f, website: e.target.value }))} placeholder="https://..." className="bg-black/30 border-white/10 text-white" />
              </div>
              <div><label className="text-xs text-muted-foreground mb-1 block">Prazo de Entrega (dias)</label>
                <Input type="number" value={form.leadTimeDays} onChange={e => setForm(f => ({ ...f, leadTimeDays: e.target.value }))} className="bg-black/30 border-white/10 text-white" />
              </div>
              <div><label className="text-xs text-muted-foreground mb-1 block">Avaliação (1–5)</label>
                <Input type="number" min="1" max="5" value={form.rating} onChange={e => setForm(f => ({ ...f, rating: e.target.value }))} className="bg-black/30 border-white/10 text-white" />
              </div>
              <div className="col-span-2"><label className="text-xs text-muted-foreground mb-1 block">Condições de Pagamento</label>
                <Input value={form.paymentTerms} onChange={e => setForm(f => ({ ...f, paymentTerms: e.target.value }))} placeholder="ex: 30/60/90 dias, boleto..." className="bg-black/30 border-white/10 text-white" />
              </div>
              <div><label className="text-xs text-muted-foreground mb-1 block">Total Pedidos</label>
                <Input type="number" value={form.totalOrders} onChange={e => setForm(f => ({ ...f, totalOrders: e.target.value }))} className="bg-black/30 border-white/10 text-white" />
              </div>
              <div><label className="text-xs text-muted-foreground mb-1 block">Total Gasto (R$)</label>
                <Input type="number" value={form.totalSpent} onChange={e => setForm(f => ({ ...f, totalSpent: e.target.value }))} className="bg-black/30 border-white/10 text-white" />
              </div>
              <div><label className="text-xs text-muted-foreground mb-1 block">Status</label>
                <select value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value }))} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                  <option value="active">Ativo</option>
                  <option value="inactive">Inativo</option>
                </select>
              </div>
            </div>
            <div><label className="text-xs text-muted-foreground mb-1 block">Observações</label>
              <textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2}
                className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white resize-none" placeholder="Notas sobre o fornecedor..." />
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1 border-white/10 text-muted-foreground" onClick={() => { setOpen(false); setEditing(null); setForm(emptyForm); }}>Cancelar</Button>
              <Button className="flex-1 bg-orange-600 hover:bg-orange-700" disabled={!form.name}
                onClick={() => {
                  const data = { ...form, leadTimeDays: parseInt(form.leadTimeDays) || 3, rating: parseFloat(form.rating) || 5, totalOrders: parseInt(form.totalOrders) || 0, totalSpent: parseFloat(form.totalSpent) || 0 };
                  editing ? save.mutate(data) : create.mutate(data);
                }}>
                {editing ? "Salvar" : "Cadastrar"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
