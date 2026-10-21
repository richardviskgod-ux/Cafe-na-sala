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
import { Star, Plus, Trash2, MessageSquare, TrendingUp, ThumbsUp, ThumbsDown, Download, Search } from "lucide-react";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface Review {
  id: number; clientId?: number; clientName: string; rating: number;
  comment?: string; category: string; source: string;
  responded: boolean; responseText?: string; createdAt: string;
}

const SOURCES = ["Google", "WhatsApp", "Presencial", "Site", "Instagram", "iFood", "Outro"];
const CATEGORIES = ["Atendimento", "Produto", "Entrega", "Preço", "Ambiente", "Geral"];

const emptyForm = { clientId: "", clientName: "", rating: 5, comment: "", category: "Geral", source: "Presencial", responseText: "" };

function StarRating({ value, onChange, readonly }: { value: number; onChange?: (v: number) => void; readonly?: boolean }) {
  return (
    <div className="flex gap-1">
      {[1, 2, 3, 4, 5].map(s => (
        <button key={s} type="button" onClick={() => !readonly && onChange?.(s)}
          className={cn("transition-all", readonly ? "cursor-default" : "cursor-pointer hover:scale-110")}>
          <Star className={cn("w-5 h-5", s <= value ? "text-yellow-400 fill-yellow-400" : "text-muted-foreground")} />
        </button>
      ))}
    </div>
  );
}

export default function Avaliacoes() {
  const [open, setOpen] = useState(false);
  const [respondingTo, setRespondingTo] = useState<Review | null>(null);
  const [responseText, setResponseText] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [filterRating, setFilterRating] = useState<number | null>(null);
  const [filterSource, setFilterSource] = useState("all");
  const [search, setSearch] = useState("");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: clients = [] } = useListClients();
  const { data: reviews = [] } = useQuery<Review[]>({
    queryKey: ["reviews"], queryFn: () => apiFetch("/api/reviews"), retry: false, initialData: [],
  });

  const create = useMutation({
    mutationFn: (data: any) => apiFetch("/api/reviews", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["reviews"] }); toast({ title: "Avaliação registrada!" }); setOpen(false); setForm(emptyForm); },
    onError: () => toast({ title: "Erro ao registrar avaliação", variant: "destructive" }),
  });

  const respond = useMutation({
    mutationFn: ({ id, text }: any) => apiFetch(`/api/reviews/${id}/respond`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ responseText: text }) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["reviews"] }); toast({ title: "Resposta salva!" }); setRespondingTo(null); setResponseText(""); },
  });

  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/reviews/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["reviews"] }),
  });

  const filtered = useMemo(() => (reviews as Review[]).filter(r => {
    if (filterRating && r.rating !== filterRating) return false;
    if (filterSource !== "all" && r.source !== filterSource) return false;
    if (search && !r.clientName.toLowerCase().includes(search.toLowerCase()) && !(r.comment || "").toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  }).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()), [reviews, filterRating, filterSource, search]);

  const avgRating = useMemo(() => {
    const all = reviews as Review[];
    if (!all.length) return 0;
    return all.reduce((a, r) => a + r.rating, 0) / all.length;
  }, [reviews]);

  const ratingDist = useMemo(() => [5, 4, 3, 2, 1].map(r => ({
    rating: r,
    count: (reviews as Review[]).filter(x => x.rating === r).length,
    pct: (reviews as Review[]).length > 0 ? ((reviews as Review[]).filter(x => x.rating === r).length / (reviews as Review[]).length) * 100 : 0,
  })), [reviews]);

  function exportCSV() {
    const rows = [["Cliente", "Nota", "Categoria", "Fonte", "Comentário", "Respondida", "Data"],
      ...filtered.map(r => [r.clientName, r.rating, r.category, r.source, r.comment || "", r.responded ? "Sim" : "Não", new Date(r.createdAt).toLocaleDateString("pt-BR")])];
    const blob = new Blob([rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "avaliacoes.csv"; a.click();
  }

  const nps = useMemo(() => {
    const all = reviews as Review[];
    if (!all.length) return null;
    const promoters = all.filter(r => r.rating === 5).length;
    const detractors = all.filter(r => r.rating <= 2).length;
    return Math.round(((promoters - detractors) / all.length) * 100);
  }, [reviews]);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <Star className="w-8 h-8 text-yellow-400" /> Avaliações & Feedbacks
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Gerencie avaliações de clientes e monitore a satisfação</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" className="border-white/10 text-muted-foreground" onClick={exportCSV}><Download className="w-4 h-4 mr-2" /> CSV</Button>
            <Button onClick={() => setOpen(true)} className="bg-yellow-600 hover:bg-yellow-700"><Plus className="w-4 h-4 mr-2" /> Registrar Avaliação</Button>
          </div>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Card className="bg-yellow-500/5 border-yellow-500/20">
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">Nota Média</p>
              <div className="flex items-center gap-2 mt-1">
                <p className="text-3xl font-bold text-yellow-400">{avgRating.toFixed(1)}</p>
                <Star className="w-6 h-6 text-yellow-400 fill-yellow-400" />
              </div>
              <StarRating value={Math.round(avgRating)} readonly />
            </CardContent>
          </Card>
          <Card className="bg-black/20 border-white/5">
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">Total de Avaliações</p>
              <p className="text-2xl font-bold text-white">{(reviews as Review[]).length}</p>
              <p className="text-xs text-muted-foreground mt-1">{(reviews as Review[]).filter(r => !r.responded).length} sem resposta</p>
            </CardContent>
          </Card>
          {nps !== null && (
            <Card className={cn("border", nps >= 50 ? "bg-emerald-500/5 border-emerald-500/20" : nps >= 0 ? "bg-yellow-500/5 border-yellow-500/20" : "bg-red-500/5 border-red-500/20")}>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">NPS</p>
                <p className={cn("text-2xl font-bold", nps >= 50 ? "text-emerald-400" : nps >= 0 ? "text-yellow-400" : "text-red-400")}>{nps}</p>
                <p className="text-xs text-muted-foreground">{nps >= 75 ? "Excelente" : nps >= 50 ? "Bom" : nps >= 0 ? "Regular" : "Crítico"}</p>
              </CardContent>
            </Card>
          )}
          <Card className="bg-black/20 border-white/5">
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">5 Estrelas</p>
              <p className="text-2xl font-bold text-yellow-400">{(reviews as Review[]).filter(r => r.rating === 5).length}</p>
              <p className="text-xs text-muted-foreground">{(reviews as Review[]).length > 0 ? (((reviews as Review[]).filter(r => r.rating === 5).length / (reviews as Review[]).length) * 100).toFixed(0) : 0}% das avaliações</p>
            </CardContent>
          </Card>
        </div>

        <div className="grid lg:grid-cols-3 gap-4">
          {/* Rating distribution */}
          <Card className="bg-black/20 border-white/5">
            <CardContent className="p-4">
              <h2 className="text-sm font-semibold text-white mb-4">Distribuição de Notas</h2>
              <div className="space-y-2">
                {ratingDist.map(d => (
                  <div key={d.rating} className="flex items-center gap-3">
                    <div className="flex items-center gap-1 w-12 shrink-0">
                      <span className="text-xs text-muted-foreground">{d.rating}</span>
                      <Star className="w-3 h-3 text-yellow-400 fill-yellow-400" />
                    </div>
                    <div className="flex-1 h-2 bg-white/5 rounded-full overflow-hidden">
                      <div className={cn("h-full rounded-full", d.rating >= 4 ? "bg-emerald-500" : d.rating === 3 ? "bg-yellow-500" : "bg-red-500")} style={{ width: `${d.pct}%` }} />
                    </div>
                    <span className="text-xs text-muted-foreground w-8 text-right shrink-0">{d.count}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Reviews list */}
          <Card className="bg-black/20 border-white/5 lg:col-span-2">
            <CardContent className="p-4">
              <div className="flex items-center gap-3 mb-4 flex-wrap">
                <div className="relative flex-1 min-w-[150px]">
                  <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3 h-3 text-muted-foreground" />
                  <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar..." className="bg-black/30 border-white/10 text-white pl-7 h-7 text-xs" />
                </div>
                <div className="flex gap-1">
                  {[null, 5, 4, 3, 2, 1].map(r => (
                    <button key={r} onClick={() => setFilterRating(r)}
                      className={cn("px-2 py-0.5 rounded text-xs border transition-all", filterRating === r ? "border-yellow-500/50 bg-yellow-500/10 text-yellow-400" : "border-white/10 text-muted-foreground hover:border-white/20")}>
                      {r === null ? "Todos" : `${r}★`}
                    </button>
                  ))}
                </div>
                <select value={filterSource} onChange={e => setFilterSource(e.target.value)} className="bg-black/30 border border-white/10 rounded px-2 py-1 text-xs text-white h-7">
                  <option value="all">Todas fontes</option>
                  {SOURCES.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div className="space-y-3 max-h-[50vh] overflow-y-auto pr-1">
                {filtered.length === 0 ? (
                  <div className="py-8 text-center text-muted-foreground"><Star className="w-10 h-10 mx-auto mb-2 opacity-20" /><p>Nenhuma avaliação encontrada.</p></div>
                ) : filtered.map(r => (
                  <div key={r.id} className="p-3 rounded-xl border border-white/5 hover:border-white/10 transition-colors">
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center shrink-0 border border-white/10">
                        <span className="text-xs font-bold text-white">{r.clientName.charAt(0).toUpperCase()}</span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-0.5">
                          <p className="text-white text-sm font-medium">{r.clientName}</p>
                          <StarRating value={r.rating} readonly />
                          <span className="text-xs text-muted-foreground ml-auto">{r.source}</span>
                        </div>
                        <div className="flex gap-2 mb-1">
                          <span className="text-xs text-muted-foreground">{r.category}</span>
                          <span className="text-xs text-muted-foreground">{new Date(r.createdAt).toLocaleDateString("pt-BR")}</span>
                        </div>
                        {r.comment && <p className="text-xs text-muted-foreground italic">"{r.comment}"</p>}
                        {r.responded && r.responseText && (
                          <div className="mt-2 p-2 bg-blue-500/5 border border-blue-500/20 rounded-lg text-xs">
                            <p className="text-blue-400 font-medium mb-0.5">Resposta da empresa:</p>
                            <p className="text-muted-foreground">{r.responseText}</p>
                          </div>
                        )}
                      </div>
                      <div className="flex flex-col gap-1 shrink-0">
                        {!r.responded && (
                          <Button size="sm" variant="ghost" className="h-6 text-xs text-blue-400 hover:bg-blue-400/10 px-2" onClick={() => { setRespondingTo(r); setResponseText(""); }}>
                            <MessageSquare className="w-3 h-3 mr-1" /> Responder
                          </Button>
                        )}
                        <Button size="icon" variant="ghost" className="h-6 w-6 text-muted-foreground hover:text-red-400" onClick={() => remove.mutate(r.id)}>
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Create dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="bg-zinc-900 border-white/10">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <Star className="w-5 h-5 text-yellow-400" /> Registrar Avaliação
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
              <label className="text-xs text-muted-foreground mb-1 block">Nome *</label>
              <Input value={form.clientName} onChange={e => setForm(f => ({ ...f, clientName: e.target.value }))} placeholder="Nome do cliente..." className="bg-black/30 border-white/10 text-white" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-2 block">Nota *</label>
              <StarRating value={form.rating} onChange={v => setForm(f => ({ ...f, rating: v }))} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Categoria</label>
                <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                  {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Fonte</label>
                <select value={form.source} onChange={e => setForm(f => ({ ...f, source: e.target.value }))} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                  {SOURCES.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Comentário</label>
              <textarea value={form.comment} onChange={e => setForm(f => ({ ...f, comment: e.target.value }))} rows={2}
                className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white resize-none" placeholder="O que o cliente disse..." />
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1 border-white/10 text-muted-foreground" onClick={() => setOpen(false)}>Cancelar</Button>
              <Button className="flex-1 bg-yellow-600 hover:bg-yellow-700" disabled={!form.clientName}
                onClick={() => create.mutate({ ...form, clientId: form.clientId ? parseInt(form.clientId) : null, responded: false })}>
                Registrar
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Respond dialog */}
      {respondingTo && (
        <Dialog open={!!respondingTo} onOpenChange={() => setRespondingTo(null)}>
          <DialogContent className="bg-zinc-900 border-white/10">
            <DialogHeader>
              <DialogTitle className="text-white flex items-center gap-2"><MessageSquare className="w-5 h-5 text-blue-400" /> Responder Avaliação</DialogTitle>
            </DialogHeader>
            <div className="space-y-3 pt-2">
              <div className="p-3 bg-white/5 rounded-lg border border-white/10">
                <div className="flex items-center gap-2 mb-1">
                  <p className="text-white font-medium text-sm">{respondingTo.clientName}</p>
                  <StarRating value={respondingTo.rating} readonly />
                </div>
                {respondingTo.comment && <p className="text-xs text-muted-foreground italic">"{respondingTo.comment}"</p>}
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Sua Resposta</label>
                <textarea value={responseText} onChange={e => setResponseText(e.target.value)} rows={3}
                  className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white resize-none" placeholder="Obrigado pelo feedback..." />
              </div>
              <div className="flex gap-2">
                <Button variant="outline" className="flex-1 border-white/10 text-muted-foreground" onClick={() => setRespondingTo(null)}>Cancelar</Button>
                <Button className="flex-1 bg-blue-600 hover:bg-blue-700" disabled={!responseText}
                  onClick={() => respond.mutate({ id: respondingTo.id, text: responseText })}>
                  Enviar Resposta
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </DashboardLayout>
  );
}
