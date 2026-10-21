import { customFetch } from "@workspace/api-client-react";
import { useState } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Store, Plus, Trash2, Star, Eye, EyeOff, Tag, Pencil } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface ShowcaseItem {
  id: number; name: string; description: string | null; price: number;
  imageUrl: string | null; available: boolean; featured: boolean;
  category: string | null; sortOrder: number; createdAt: string;
}

const emptyForm = { name: "", description: "", price: "", imageUrl: "", category: "", featured: false };

export default function Vitrine() {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ShowcaseItem | null>(null);
  const [form, setForm] = useState(emptyForm);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: items = [] } = useQuery<ShowcaseItem[]>({
    queryKey: ["showcase"],
    queryFn: () => apiFetch("/api/showcase"),
  });

  const create = useMutation({
    mutationFn: (data: any) => apiFetch("/api/showcase", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
    }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["showcase"] }); toast({ title: "Item adicionado à vitrine!" }); handleClose(); },
  });

  const update = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => apiFetch(`/api/showcase/${id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
    }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["showcase"] }); toast({ title: "Item atualizado!" }); handleClose(); },
  });

  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/showcase/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["showcase"] }),
  });

  const handleClose = () => { setOpen(false); setEditing(null); setForm(emptyForm); };

  const handleEdit = (item: ShowcaseItem) => {
    setEditing(item);
    setForm({ name: item.name, description: item.description || "", price: String(item.price), imageUrl: item.imageUrl || "", category: item.category || "", featured: item.featured });
    setOpen(true);
  };

  const handleSubmit = () => {
    const data = { ...form, price: parseFloat(form.price) || 0 };
    if (editing) update.mutate({ id: editing.id, data });
    else create.mutate(data);
  };

  const toggleAvailable = (item: ShowcaseItem) => update.mutate({ id: item.id, data: { available: !item.available } });
  const toggleFeatured = (item: ShowcaseItem) => update.mutate({ id: item.id, data: { featured: !item.featured } });

  const featured = (items as ShowcaseItem[]).filter(i => i.featured);
  const regular = (items as ShowcaseItem[]).filter(i => !i.featured);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <Store className="w-8 h-8 text-amber-400" /> Vitrine Digital
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Catálogo de produtos para exibição e divulgação</p>
          </div>
          <Button onClick={() => setOpen(true)} className="bg-amber-600 hover:bg-amber-700 text-white">
            <Plus className="w-4 h-4 mr-2" /> Adicionar Item
          </Button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: "Total de Itens", value: (items as ShowcaseItem[]).length, color: "text-amber-400", bg: "bg-amber-400/10 border-amber-400/20", icon: Store },
            { label: "Destaques", value: featured.length, color: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/20", icon: Star },
            { label: "Disponíveis", value: (items as ShowcaseItem[]).filter(i => i.available).length, color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20", icon: Eye },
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

        {/* Featured */}
        {featured.length > 0 && (
          <div>
            <h2 className="text-sm font-semibold text-white flex items-center gap-2 mb-3">
              <Star className="w-4 h-4 text-yellow-400" /> Destaques
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {featured.map(item => <ShowcaseCard key={item.id} item={item} onEdit={handleEdit} onRemove={id => remove.mutate(id)} onToggleAvailable={toggleAvailable} onToggleFeatured={toggleFeatured} />)}
            </div>
          </div>
        )}

        {/* Regular */}
        <div>
          {featured.length > 0 && <h2 className="text-sm font-semibold text-white mb-3">Outros Produtos</h2>}
          {(items as ShowcaseItem[]).length === 0 ? (
            <div className="py-12 text-center text-muted-foreground border border-dashed border-white/10 rounded-2xl">
              <Store className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p>Nenhum item na vitrine ainda.</p>
              <p className="text-xs mt-1">Adicione produtos para criar seu catálogo digital.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {regular.map(item => <ShowcaseCard key={item.id} item={item} onEdit={handleEdit} onRemove={id => remove.mutate(id)} onToggleAvailable={toggleAvailable} onToggleFeatured={toggleFeatured} />)}
            </div>
          )}
        </div>
      </div>

      {/* Dialog */}
      <Dialog open={open} onOpenChange={v => { if (!v) handleClose(); else setOpen(true); }}>
        <DialogContent className="bg-zinc-900 border-white/10 max-w-md">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <Store className="w-5 h-5 text-amber-400" /> {editing ? "Editar Item" : "Novo Item da Vitrine"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-2">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Nome *</label>
              <Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                placeholder="Nome do produto" className="bg-black/30 border-white/10 text-white" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Descrição</label>
              <textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                placeholder="Descrição para o cliente..."
                className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white resize-none h-16" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Preço (R$) *</label>
                <Input type="number" step="0.01" value={form.price} onChange={e => setForm(f => ({ ...f, price: e.target.value }))}
                  placeholder="0,00" className="bg-black/30 border-white/10 text-white" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Categoria</label>
                <Input value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}
                  placeholder="ex: Bebidas" className="bg-black/30 border-white/10 text-white" />
              </div>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">URL da imagem</label>
              <Input value={form.imageUrl} onChange={e => setForm(f => ({ ...f, imageUrl: e.target.value }))}
                placeholder="https://..." className="bg-black/30 border-white/10 text-white" />
            </div>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={form.featured} onChange={e => setForm(f => ({ ...f, featured: e.target.checked }))}
                className="rounded" />
              <span className="text-sm text-white flex items-center gap-1"><Star className="w-3.5 h-3.5 text-yellow-400" /> Destacar este item</span>
            </label>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1 border-white/10 text-muted-foreground" onClick={handleClose}>Cancelar</Button>
              <Button className="flex-1 bg-amber-600 hover:bg-amber-700"
                disabled={!form.name || !form.price || create.isPending || update.isPending}
                onClick={handleSubmit}>
                {editing ? "Salvar" : "Adicionar"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}

function ShowcaseCard({ item, onEdit, onRemove, onToggleAvailable, onToggleFeatured }: {
  item: ShowcaseItem; onEdit: (i: ShowcaseItem) => void; onRemove: (id: number) => void;
  onToggleAvailable: (i: ShowcaseItem) => void; onToggleFeatured: (i: ShowcaseItem) => void;
}) {
  return (
    <Card className={cn("border transition-all group", item.available ? "bg-black/20 border-white/5 hover:border-amber-400/20" : "bg-black/10 border-white/5 opacity-60")}>
      <CardContent className="p-4">
        {item.imageUrl && (
          <div className="w-full h-36 rounded-xl overflow-hidden mb-3 bg-white/5">
            <img src={item.imageUrl} alt={item.name} className="w-full h-full object-cover" onError={e => { (e.target as HTMLImageElement).style.display = "none"; }} />
          </div>
        )}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <p className="text-white font-semibold text-sm truncate">{item.name}</p>
              {item.featured && <Star className="w-3.5 h-3.5 text-yellow-400 shrink-0" />}
              {!item.available && <span className="text-xs text-red-400 bg-red-400/10 px-1 py-0.5 rounded-full border border-red-400/20">Indisponível</span>}
            </div>
            {item.category && <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5"><Tag className="w-2.5 h-2.5" />{item.category}</p>}
            {item.description && <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{item.description}</p>}
          </div>
          <p className="text-base font-bold text-amber-400 shrink-0">{formatCurrency(item.price)}</p>
        </div>
        <div className="flex gap-1 mt-3">
          <Button size="sm" variant="ghost" className="h-7 flex-1 text-xs text-muted-foreground hover:text-white" onClick={() => onToggleAvailable(item)}>
            {item.available ? <><EyeOff className="w-3 h-3 mr-1" />Indisponibilizar</> : <><Eye className="w-3 h-3 mr-1" />Disponibilizar</>}
          </Button>
          <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-yellow-400" onClick={() => onToggleFeatured(item)}>
            <Star className={cn("w-3.5 h-3.5", item.featured ? "fill-yellow-400 text-yellow-400" : "")} />
          </Button>
          <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-blue-400" onClick={() => onEdit(item)}>
            <Pencil className="w-3.5 h-3.5" />
          </Button>
          <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-red-400" onClick={() => onRemove(item.id)}>
            <Trash2 className="w-3.5 h-3.5" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
