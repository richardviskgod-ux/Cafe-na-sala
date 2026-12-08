import { customFetch } from "@workspace/api-client-react";
import { useState, useMemo } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Truck, Plus, Trash2, Pencil, Phone, Mail, Globe, Building2,
  MapPin, Tag, CreditCard, Search, CheckCircle, XCircle, FileCode2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { NfeImportDialog } from "@/features/products/NfeImportDialog";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface Supplier {
  id: number;
  name: string;
  tradeName?: string | null;
  registrationStatus?: string | null;
  cnpj: string | null;
  email: string | null;
  phone: string | null;
  contact: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  category: string | null;
  paymentTerms: string | null;
  website: string | null;
  notes: string | null;
  active: boolean;
  totalOrders: number;
  lastOrderDate: string | null;
}

const CATEGORIES = ["Café & Bebidas", "Alimentos", "Embalagens", "Equipamentos", "Limpeza", "Papelaria", "Serviços", "Outros"];

const emptyForm = {
  tradeName: "", registrationStatus: "",
  name: "", cnpj: "", email: "", phone: "", contact: "", address: "",
  city: "", state: "", category: "", paymentTerms: "", website: "", notes: "",
};

export default function Fornecedores() {
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupMessage, setLookupMessage] = useState("");
  const [reviewed, setReviewed] = useState(false);
  const [open, setOpen] = useState(false);
  const [nfeOpen, setNfeOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [search, setSearch] = useState("");
  const [filterCat, setFilterCat] = useState("Todos");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: suppliers = [] } = useQuery<Supplier[]>({
    queryKey: ["suppliers"],
    queryFn: () => apiFetch("/api/suppliers"),
  });

  const create = useMutation({
    mutationFn: (data: any) => apiFetch("/api/suppliers", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["suppliers"] });
      toast({ title: "Fornecedor adicionado!" });
      handleClose();
    },
    onError: (error: Error) => toast({ title: "Não foi possível salvar", description: error.message, variant: "destructive" }),
  });

  const update = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => apiFetch(`/api/suppliers/${id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["suppliers"] });
      toast({ title: "Fornecedor atualizado!" });
      handleClose();
    },
    onError: (error: Error) => toast({ title: "Não foi possível salvar", description: error.message, variant: "destructive" }),
  });

  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/suppliers/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["suppliers"] }),
  });

  const handleClose = () => { setOpen(false); setEditing(null); setForm(emptyForm); setLookupMessage(""); setReviewed(false); };
  const handleEdit = (s: Supplier) => {
    setEditing(s);
    setLookupMessage(""); setReviewed(false);
    setForm({ name: s.name, tradeName: s.tradeName || "", registrationStatus: s.registrationStatus || "", cnpj: s.cnpj || "", email: s.email || "", phone: s.phone || "",
      contact: s.contact || "", address: s.address || "", city: s.city || "", state: s.state || "",
      category: s.category || "", paymentTerms: s.paymentTerms || "", website: s.website || "", notes: s.notes || "" });
    setOpen(true);
  };
  const handleSubmit = () => {
    if (!form.name.trim() || (lookupMessage.startsWith("Dados consultados") && !reviewed)) {
      toast({ title: "Revise e confirme os dados antes de salvar", variant: "destructive" }); return;
    }
    if (editing) update.mutate({ id: editing.id, data: form });
    else create.mutate(form);
  };
  async function lookupCnpj() {
    const cnpj = form.cnpj.toUpperCase().replace(/[^0-9A-Z]/g, "");
    setLookupBusy(true); setLookupMessage(""); setReviewed(false);
    try {
      const data = await apiFetch(`/api/suppliers/cnpj/${encodeURIComponent(cnpj)}`);
      setForm(previous => ({ ...previous, name: data.name, tradeName: data.tradeName,
        cnpj: data.cnpj, address: data.address, city: data.city, state: data.state, registrationStatus: data.registrationStatus }));
      setLookupMessage(`Dados consultados em ${data.source}. Revise os campos antes de salvar.`);
    } catch (error) { setLookupMessage(error instanceof Error ? error.message : "Consulta indisponível; preencha manualmente."); }
    finally { setLookupBusy(false); }
  }

  const categories = useMemo(() => ["Todos", ...new Set((suppliers as Supplier[]).map(s => s.category || "Outros").filter(Boolean))], [suppliers]);

  const filtered = useMemo(() => (suppliers as Supplier[]).filter(s => {
    const q = search.toLowerCase();
    const matchSearch = !q || s.name.toLowerCase().includes(q) || (s.cnpj || "").includes(q) || (s.email || "").toLowerCase().includes(q);
    const matchCat = filterCat === "Todos" || s.category === filterCat;
    return matchSearch && matchCat;
  }), [suppliers, search, filterCat]);

  const stats = useMemo(() => ({
    total: (suppliers as Supplier[]).length,
    active: (suppliers as Supplier[]).filter(s => s.active).length,
    categories: new Set((suppliers as Supplier[]).map(s => s.category)).size,
  }), [suppliers]);

  const f = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm(p => ({ ...p, [k]: e.target.value }));

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <Truck className="w-8 h-8 text-orange-400" /> Fornecedores
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Gestão de fornecedores e parceiros comerciais</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <Button variant="outline" onClick={() => setNfeOpen(true)} className="border-violet-500/30 text-violet-200 hover:bg-violet-500/15">
              <FileCode2 className="w-4 h-4 mr-2" /> Importar XML (NF-e)
            </Button>
            <Button onClick={() => setOpen(true)} className="bg-orange-600 hover:bg-orange-700 text-white">
              <Plus className="w-4 h-4 mr-2" /> Novo Fornecedor
            </Button>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: "Total", value: stats.total, icon: Truck, color: "text-orange-400", bg: "bg-orange-400/10 border-orange-400/20" },
            { label: "Ativos", value: stats.active, icon: CheckCircle, color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20" },
            { label: "Categorias", value: stats.categories, icon: Tag, color: "text-violet-400", bg: "bg-violet-400/10 border-violet-400/20" },
          ].map(s => (
            <Card key={s.label} className={`border ${s.bg}`}>
              <CardContent className="p-4 flex items-center gap-3">
                <s.icon className={`w-8 h-8 ${s.color} shrink-0`} />
                <div>
                  <p className="text-xs text-muted-foreground">{s.label}</p>
                  <p className={`text-xl font-bold ${s.color}`}>{s.value}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Buscar por nome, CNPJ, email..." className="pl-9 bg-black/30 border-white/10 text-white" />
          </div>
          <select value={filterCat} onChange={e => setFilterCat(e.target.value)}
            className="bg-black/30 border border-white/10 rounded-xl px-3 py-2 text-sm text-white">
            {categories.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>

        {/* List */}
        <div className="grid gap-3">
          {filtered.length === 0 && (
            <div className="py-12 text-center text-muted-foreground border border-dashed border-white/10 rounded-2xl">
              <Truck className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p>Nenhum fornecedor encontrado.</p>
              <p className="text-xs mt-1">Cadastre seus fornecedores para controlar compras e pedidos.</p>
            </div>
          )}
          {filtered.map(sup => (
            <Card key={sup.id} className={cn("border transition-all", sup.active ? "bg-black/20 border-white/5 hover:border-orange-400/20" : "bg-black/10 border-white/5 opacity-60")}>
              <CardContent className="p-5">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-orange-500/30 to-amber-500/30 flex items-center justify-center text-white font-bold text-lg shrink-0">
                    {sup.name[0].toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-white font-semibold">{sup.name}</h3>
                      {sup.category && (
                        <span className="text-xs text-orange-400 bg-orange-400/10 px-1.5 py-0.5 rounded-full border border-orange-400/20">
                          {sup.category}
                        </span>
                      )}
                      {!sup.active && (
                        <span className="text-xs text-red-400 bg-red-400/10 px-1.5 py-0.5 rounded-full border border-red-400/20">Inativo</span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1.5">
                      {sup.contact && <span className="text-xs text-muted-foreground flex items-center gap-1"><Building2 className="w-3 h-3" /> {sup.contact}</span>}
                      {sup.phone && <span className="text-xs text-muted-foreground flex items-center gap-1"><Phone className="w-3 h-3" /> {sup.phone}</span>}
                      {sup.email && <span className="text-xs text-muted-foreground flex items-center gap-1"><Mail className="w-3 h-3" /> {sup.email}</span>}
                      {(sup.city || sup.state) && <span className="text-xs text-muted-foreground flex items-center gap-1"><MapPin className="w-3 h-3" /> {[sup.city, sup.state].filter(Boolean).join(", ")}</span>}
                      {sup.paymentTerms && <span className="text-xs text-muted-foreground flex items-center gap-1"><CreditCard className="w-3 h-3" /> {sup.paymentTerms}</span>}
                      {sup.website && (
                        <a href={sup.website.startsWith("http") ? sup.website : `https://${sup.website}`} target="_blank" rel="noreferrer"
                          className="text-xs text-blue-400 flex items-center gap-1 hover:underline">
                          <Globe className="w-3 h-3" /> Site
                        </a>
                      )}
                    </div>
                    {sup.notes && <p className="text-xs text-muted-foreground mt-1 italic truncate">{sup.notes}</p>}
                    {sup.cnpj && <p className="text-xs text-muted-foreground mt-0.5">CNPJ: {sup.cnpj}</p>}
                  </div>
                  <div className="flex gap-1 shrink-0">
                    <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-orange-400" onClick={() => handleEdit(sup)}>
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-red-400" onClick={() => remove.mutate(sup.id)}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      {/* Dialog */}
      <Dialog open={open} onOpenChange={v => { if (!v) handleClose(); else setOpen(true); }}>
        <DialogContent className="bg-zinc-900 border-white/10 max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <Truck className="w-5 h-5 text-orange-400" /> {editing ? "Editar Fornecedor" : "Novo Fornecedor"}
            </DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="sm:col-span-2">
              <label className="text-xs text-muted-foreground mb-1 block">Razão social / Nome *</label>
              <Input value={form.name} onChange={f("name")} placeholder="Nome do fornecedor" className="bg-black/30 border-white/10 text-white" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">CNPJ</label>
              <Input value={form.cnpj} onChange={f("cnpj")} placeholder="00.000.000/0000-00" className="bg-black/30 border-white/10 text-white" />
              <Button type="button" variant="outline" className="mt-2" disabled={lookupBusy || form.cnpj.replace(/[^0-9A-Z]/gi, "").length !== 14} onClick={lookupCnpj}>{lookupBusy ? "Consultando..." : "Consultar CNPJ"}</Button>
            </div>
            <div><label className="text-xs text-muted-foreground mb-1 block">Nome fantasia</label><Input value={form.tradeName} onChange={f("tradeName")} /></div>
            <div><label className="text-xs text-muted-foreground mb-1 block">Situação cadastral</label><Input value={form.registrationStatus} onChange={f("registrationStatus")} /></div>
            {lookupMessage && <div className="sm:col-span-2 space-y-2"><p role="status" className="text-sm">{lookupMessage}</p>
              {lookupMessage.startsWith("Dados consultados") && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={reviewed} onChange={e => setReviewed(e.target.checked)} />Revisei e confirmo os dados preenchidos.</label>}</div>}
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Contato principal</label>
              <Input value={form.contact} onChange={f("contact")} placeholder="Nome do responsável" className="bg-black/30 border-white/10 text-white" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Telefone</label>
              <Input value={form.phone} onChange={f("phone")} placeholder="(00) 00000-0000" className="bg-black/30 border-white/10 text-white" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Email</label>
              <Input value={form.email} onChange={f("email")} type="email" placeholder="email@fornecedor.com" className="bg-black/30 border-white/10 text-white" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Categoria</label>
              <select value={form.category} onChange={f("category")} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                <option value="">Selecionar...</option>
                {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Prazo de pagamento</label>
              <Input value={form.paymentTerms} onChange={f("paymentTerms")} placeholder="ex: 30/60 dias, À vista" className="bg-black/30 border-white/10 text-white" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Cidade</label>
              <Input value={form.city} onChange={f("city")} placeholder="Cidade" className="bg-black/30 border-white/10 text-white" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Estado (UF)</label>
              <Input value={form.state} onChange={f("state")} placeholder="ES" maxLength={2} className="bg-black/30 border-white/10 text-white" />
            </div>
            <div className="sm:col-span-2">
              <label className="text-xs text-muted-foreground mb-1 block">Endereço</label>
              <Input value={form.address} onChange={f("address")} placeholder="Rua, número, bairro..." className="bg-black/30 border-white/10 text-white" />
            </div>
            <div className="sm:col-span-2">
              <label className="text-xs text-muted-foreground mb-1 block">Website</label>
              <Input value={form.website} onChange={f("website")} placeholder="www.fornecedor.com.br" className="bg-black/30 border-white/10 text-white" />
            </div>
            <div className="sm:col-span-2">
              <label className="text-xs text-muted-foreground mb-1 block">Observações</label>
              <textarea value={form.notes} onChange={f("notes")} placeholder="Informações adicionais..."
                className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white resize-none h-20" />
            </div>
          </div>
          <div className="flex gap-2 pt-2">
            <Button variant="outline" className="flex-1 border-white/10 text-muted-foreground" onClick={handleClose}>Cancelar</Button>
            <Button className="flex-1 bg-orange-600 hover:bg-orange-700"
              disabled={!form.name || create.isPending || update.isPending}
              onClick={handleSubmit}>
              {create.isPending || update.isPending ? "Salvando..." : editing ? "Salvar" : "Adicionar"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <NfeImportDialog open={nfeOpen} onOpenChange={setNfeOpen} />
    </DashboardLayout>
  );
}
