import { customFetch } from "@workspace/api-client-react";
import { useState, useMemo } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  StickyNote, Plus, Trash2, Pencil, Pin, PinOff, Search, X,
} from "lucide-react";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface Note {
  id: number;
  title: string;
  content: string;
  color: string;
  pinned: boolean;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

const COLORS = [
  { key: "yellow", bg: "bg-yellow-500/10 border-yellow-500/30", text: "text-yellow-300", header: "bg-yellow-500/20" },
  { key: "blue", bg: "bg-blue-500/10 border-blue-500/30", text: "text-blue-300", header: "bg-blue-500/20" },
  { key: "green", bg: "bg-emerald-500/10 border-emerald-500/30", text: "text-emerald-300", header: "bg-emerald-500/20" },
  { key: "red", bg: "bg-red-500/10 border-red-500/30", text: "text-red-300", header: "bg-red-500/20" },
  { key: "purple", bg: "bg-violet-500/10 border-violet-500/30", text: "text-violet-300", header: "bg-violet-500/20" },
  { key: "pink", bg: "bg-pink-500/10 border-pink-500/30", text: "text-pink-300", header: "bg-pink-500/20" },
  { key: "orange", bg: "bg-orange-500/10 border-orange-500/30", text: "text-orange-300", header: "bg-orange-500/20" },
  { key: "teal", bg: "bg-teal-500/10 border-teal-500/30", text: "text-teal-300", header: "bg-teal-500/20" },
];

const getColor = (key: string) => COLORS.find(c => c.key === key) || COLORS[0];

const emptyForm = { title: "", content: "", color: "yellow", tags: "" };

export default function Notas() {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Note | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [search, setSearch] = useState("");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: notes = [] } = useQuery<Note[]>({
    queryKey: ["internal-notes"],
    queryFn: () => apiFetch("/api/internal-notes"),
  });

  const create = useMutation({
    mutationFn: (data: any) => apiFetch("/api/internal-notes", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
    }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["internal-notes"] }); toast({ title: "Nota criada!" }); handleClose(); },
  });

  const update = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => apiFetch(`/api/internal-notes/${id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
    }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["internal-notes"] }); toast({ title: "Nota salva!" }); handleClose(); },
  });

  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/internal-notes/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["internal-notes"] }),
  });

  const togglePin = (n: Note) => update.mutate({ id: n.id, data: { ...n, pinned: !n.pinned, tags: n.tags.join(",") } });

  const handleClose = () => { setOpen(false); setEditing(null); setForm(emptyForm); };
  const handleEdit = (n: Note) => {
    setEditing(n);
    setForm({ title: n.title, content: n.content, color: n.color, tags: n.tags.join(", ") });
    setOpen(true);
  };
  const handleSubmit = () => {
    const data = { ...form, tags: form.tags.split(",").map(t => t.trim()).filter(Boolean) };
    if (editing) update.mutate({ id: editing.id, data });
    else create.mutate(data);
  };

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return (notes as Note[]).filter(n =>
      !q || n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q) || n.tags.some(t => t.toLowerCase().includes(q))
    );
  }, [notes, search]);

  const pinned = filtered.filter(n => n.pinned);
  const unpinned = filtered.filter(n => !n.pinned);

  const formatDate = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <StickyNote className="w-8 h-8 text-yellow-400" /> Notas Internas
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Anotações, lembretes e recados da equipe</p>
          </div>
          <Button onClick={() => setOpen(true)} className="bg-yellow-600 hover:bg-yellow-700 text-white">
            <Plus className="w-4 h-4 mr-2" /> Nova Nota
          </Button>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Buscar notas..." className="pl-9 bg-black/30 border-white/10 text-white" />
        </div>

        {/* Notes grid */}
        {filtered.length === 0 && (
          <div className="py-12 text-center text-muted-foreground border border-dashed border-white/10 rounded-2xl">
            <StickyNote className="w-10 h-10 mx-auto mb-3 opacity-30" />
            <p>Nenhuma nota encontrada.</p>
            <p className="text-xs mt-1">Crie notas para recados, lembretes e observações importantes.</p>
          </div>
        )}

        {pinned.length > 0 && (
          <div>
            <p className="text-xs text-muted-foreground mb-2 flex items-center gap-1.5"><Pin className="w-3 h-3" /> Fixadas</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {pinned.map(n => <NoteCard key={n.id} note={n} onEdit={handleEdit} onDelete={id => remove.mutate(id)} onTogglePin={togglePin} formatDate={formatDate} />)}
            </div>
          </div>
        )}
        {unpinned.length > 0 && (
          <div>
            {pinned.length > 0 && <p className="text-xs text-muted-foreground mb-2">Outras</p>}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {unpinned.map(n => <NoteCard key={n.id} note={n} onEdit={handleEdit} onDelete={id => remove.mutate(id)} onTogglePin={togglePin} formatDate={formatDate} />)}
            </div>
          </div>
        )}
      </div>

      {/* Dialog */}
      <Dialog open={open} onOpenChange={v => { if (!v) handleClose(); else setOpen(true); }}>
        <DialogContent className="bg-zinc-900 border-white/10 max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <StickyNote className="w-5 h-5 text-yellow-400" /> {editing ? "Editar Nota" : "Nova Nota"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Título *</label>
              <Input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                placeholder="Título da nota..." className="bg-black/30 border-white/10 text-white" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Conteúdo *</label>
              <textarea value={form.content} onChange={e => setForm(f => ({ ...f, content: e.target.value }))}
                placeholder="Escreva sua nota aqui..."
                className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white resize-none h-32" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-2 block">Cor</label>
              <div className="flex gap-2 flex-wrap">
                {COLORS.map(c => (
                  <button key={c.key} onClick={() => setForm(f => ({ ...f, color: c.key }))}
                    className={cn("w-7 h-7 rounded-lg border-2 transition-all", c.bg.split(" ")[0],
                      form.color === c.key ? "border-white scale-110" : "border-transparent")}>
                    <div className={cn("w-full h-full rounded-md", c.bg.split(" ")[0])} />
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Tags (separar por vírgula)</label>
              <Input value={form.tags} onChange={e => setForm(f => ({ ...f, tags: e.target.value }))}
                placeholder="urgente, reunião, tarefa..." className="bg-black/30 border-white/10 text-white" />
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1 border-white/10 text-muted-foreground" onClick={handleClose}>Cancelar</Button>
              <Button className="flex-1 bg-yellow-600 hover:bg-yellow-700"
                disabled={!form.title || !form.content || create.isPending || update.isPending}
                onClick={handleSubmit}>
                {create.isPending || update.isPending ? "Salvando..." : editing ? "Salvar" : "Criar"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}

function NoteCard({ note, onEdit, onDelete, onTogglePin, formatDate }: {
  note: Note;
  onEdit: (n: Note) => void;
  onDelete: (id: number) => void;
  onTogglePin: (n: Note) => void;
  formatDate: (iso: string) => string;
}) {
  const c = getColor(note.color);
  return (
    <div className={cn("rounded-2xl border p-4 flex flex-col gap-2 hover:scale-[1.01] transition-all group", c.bg)}>
      <div className="flex items-start justify-between gap-2">
        <h3 className={cn("font-semibold text-sm leading-tight flex-1 min-w-0 truncate", c.text)}>{note.title}</h3>
        <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
          <button onClick={() => onTogglePin(note)}
            className="w-6 h-6 rounded-lg flex items-center justify-center text-muted-foreground hover:text-white transition-colors">
            {note.pinned ? <PinOff className="w-3 h-3" /> : <Pin className="w-3 h-3" />}
          </button>
          <button onClick={() => onEdit(note)}
            className="w-6 h-6 rounded-lg flex items-center justify-center text-muted-foreground hover:text-white transition-colors">
            <Pencil className="w-3 h-3" />
          </button>
          <button onClick={() => onDelete(note.id)}
            className="w-6 h-6 rounded-lg flex items-center justify-center text-muted-foreground hover:text-red-400 transition-colors">
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>
      <p className="text-xs text-white/70 whitespace-pre-wrap flex-1 leading-relaxed line-clamp-6">{note.content}</p>
      {note.tags.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {note.tags.map(t => (
            <span key={t} className="text-xs text-muted-foreground bg-black/20 px-1.5 py-0.5 rounded-full">#{t}</span>
          ))}
        </div>
      )}
      <p className="text-xs text-muted-foreground">{formatDate(note.updatedAt)}</p>
    </div>
  );
}
