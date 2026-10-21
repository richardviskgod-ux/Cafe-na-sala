import { customFetch } from "@workspace/api-client-react";
import { useState } from "react";
import { Plus, Trash2, Pencil, Users, Phone, Mail, ShieldCheck, ToggleLeft, ToggleRight, KeyRound } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { DashboardLayout } from "./DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation } from "@tanstack/react-query";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

async function apiFetch(path: string, opts?: RequestInit) {
  const res = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

const ROLES = [
  { value: "dono", label: "Dono", color: "text-yellow-400 bg-yellow-400/10 border-yellow-400/30" },
  { value: "gerente", label: "Gerente", color: "text-violet-400 bg-violet-400/10 border-violet-400/30" },
  { value: "vendedor", label: "Vendedor", color: "text-emerald-400 bg-emerald-400/10 border-emerald-400/30" },
  { value: "caixa", label: "Caixa", color: "text-blue-400 bg-blue-400/10 border-blue-400/30" },
  { value: "estoque", label: "Estoque", color: "text-orange-400 bg-orange-400/10 border-orange-400/30" },
  { value: "entregador", label: "Entregador", color: "text-pink-400 bg-pink-400/10 border-pink-400/30" },
] as const;

type Role = typeof ROLES[number]["value"];

interface Employee {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  role: Role;
  pin: string | null;
  active: boolean;
  createdAt: string;
}

type FormState = { name: string; email: string; phone: string; role: Role; pin: string };
const emptyForm: FormState = { name: "", email: "", phone: "", role: "vendedor", pin: "" };

function getRoleInfo(role: string) {
  return ROLES.find(r => r.value === role) ?? ROLES[2];
}

function rolePermissions(role: Role): string[] {
  const map: Record<Role, string[]> = {
    dono: ["Acesso total ao sistema"],
    gerente: ["Produtos", "Clientes", "Vendas", "Financeiro", "Relatórios", "Funcionários"],
    vendedor: ["Produtos", "Clientes", "Vendas", "Loja Interna", "Propostas"],
    caixa: ["Vendas", "Loja Interna", "Financeiro", "Contas"],
    estoque: ["Produtos", "Ordens de Serviço"],
    entregador: ["Ordens de Serviço"],
  };
  return map[role] ?? [];
}

export default function Funcionarios() {
  const [isOpen, setIsOpen] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const refetch = () => queryClient.invalidateQueries({ queryKey: ["employees"] });

  const { data: employees = [], isLoading } = useQuery<Employee[]>({
    queryKey: ["employees"],
    queryFn: () => apiFetch("/api/employees"),
  });

  const createMutation = useMutation({
    mutationFn: (data: Omit<FormState, "pin"> & { pin?: string }) =>
      apiFetch("/api/employees", { method: "POST", body: JSON.stringify(data), headers: { "Content-Type": "application/json" } }),
    onSuccess: () => { refetch(); setIsOpen(false); toast({ title: "✅ Funcionário cadastrado!" }); },
    onError: () => toast({ title: "Erro ao cadastrar funcionário.", variant: "destructive" }),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: Partial<FormState & { active: boolean }> }) =>
      apiFetch(`/api/employees/${id}`, { method: "PATCH", body: JSON.stringify(data), headers: { "Content-Type": "application/json" } }),
    onSuccess: () => { refetch(); setIsOpen(false); toast({ title: "✅ Funcionário atualizado!" }); },
    onError: () => toast({ title: "Erro ao atualizar.", variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/employees/${id}`, { method: "DELETE" }),
    onSuccess: () => { refetch(); toast({ title: "Funcionário removido." }); },
    onError: () => toast({ title: "Erro ao remover.", variant: "destructive" }),
  });

  const openAdd = () => { setEditing(null); setForm(emptyForm); setIsOpen(true); };
  const openEdit = (e: Employee) => {
    setEditing(e);
    setForm({ name: e.name, email: e.email ?? "", phone: e.phone ?? "", role: e.role, pin: e.pin ?? "" });
    setIsOpen(true);
  };

  const handleSubmit = () => {
    if (!form.name.trim()) { toast({ title: "Nome obrigatório", variant: "destructive" }); return; }
    const payload = { name: form.name.trim(), email: form.email, phone: form.phone, role: form.role, pin: form.pin || undefined };
    if (editing) updateMutation.mutate({ id: editing.id, data: payload });
    else createMutation.mutate(payload);
  };

  const toggleActive = (e: Employee) => {
    updateMutation.mutate({ id: e.id, data: { active: !e.active } });
  };

  const handleDelete = (id: number) => {
    if (confirm("Remover funcionário?")) deleteMutation.mutate(id);
  };

  const active = employees.filter(e => e.active);
  const inactive = employees.filter(e => !e.active);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-display font-bold text-white flex items-center gap-3">
              <Users className="w-7 h-7 text-violet-400" />
              Funcionários
            </h1>
            <p className="text-muted-foreground text-sm mt-1">
              Gerencie sua equipe e cargos
            </p>
          </div>
          <Button onClick={openAdd} className="bg-violet-600 hover:bg-violet-500 text-white gap-2">
            <Plus className="w-4 h-4" /> Novo Funcionário
          </Button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {ROLES.slice(0, 4).map(r => {
            const count = employees.filter(e => e.role === r.value && e.active).length;
            return (
              <div key={r.value} className={`border rounded-xl px-4 py-3 ${r.color}`}>
                <p className="text-xs font-medium opacity-70">{r.label}</p>
                <p className="text-2xl font-bold">{count}</p>
              </div>
            );
          })}
        </div>

        {/* Active employees */}
        {isLoading ? (
          <div className="flex justify-center py-12">
            <div className="w-8 h-8 border-2 border-violet-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : (
          <>
            {active.length === 0 && inactive.length === 0 ? (
              <Card className="border-white/10 bg-white/5">
                <CardContent className="flex flex-col items-center justify-center py-16 gap-3">
                  <Users className="w-12 h-12 text-muted-foreground" />
                  <p className="text-muted-foreground text-center">Nenhum funcionário cadastrado ainda.<br />Clique em "Novo Funcionário" para começar.</p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-4">
                {active.length > 0 && (
                  <div>
                    <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">Equipe Ativa ({active.length})</h2>
                    <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                      {active.map(emp => <EmployeeCard key={emp.id} emp={emp} onEdit={openEdit} onDelete={handleDelete} onToggle={toggleActive} />)}
                    </div>
                  </div>
                )}
                {inactive.length > 0 && (
                  <div>
                    <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">Inativos ({inactive.length})</h2>
                    <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                      {inactive.map(emp => <EmployeeCard key={emp.id} emp={emp} onEdit={openEdit} onDelete={handleDelete} onToggle={toggleActive} />)}
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Dialog */}
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="bg-zinc-900 border-white/10 text-white max-w-md">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <Users className="w-5 h-5 text-violet-400" />
              {editing ? "Editar Funcionário" : "Novo Funcionário"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div>
              <label className="text-xs text-muted-foreground mb-1.5 block">Nome *</label>
              <Input
                placeholder="Nome completo"
                value={form.name}
                onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                className="bg-white/5 border-white/10 text-white placeholder:text-muted-foreground"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1.5 block">Cargo *</label>
              <div className="grid grid-cols-3 gap-2">
                {ROLES.map(r => (
                  <button
                    key={r.value}
                    onClick={() => setForm(f => ({ ...f, role: r.value }))}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold border transition-all ${form.role === r.value ? r.color + " ring-1 ring-current" : "border-white/10 text-muted-foreground hover:bg-white/5"}`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
              <div className="mt-2 px-3 py-2 rounded-lg bg-white/5 border border-white/10">
                <p className="text-xs text-muted-foreground mb-1">Permissões:</p>
                <p className="text-xs text-white/80">{rolePermissions(form.role).join(" · ")}</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1.5 block flex items-center gap-1"><Phone className="w-3 h-3" /> Telefone</label>
                <Input
                  placeholder="(27) 99999-9999"
                  value={form.phone}
                  onChange={e => setForm(f => ({ ...f, phone: e.target.value }))}
                  className="bg-white/5 border-white/10 text-white placeholder:text-muted-foreground"
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1.5 block flex items-center gap-1"><KeyRound className="w-3 h-3" /> PIN (4 dígitos)</label>
                <Input
                  placeholder="••••"
                  maxLength={4}
                  value={form.pin}
                  onChange={e => setForm(f => ({ ...f, pin: e.target.value.replace(/\D/g, "") }))}
                  className="bg-white/5 border-white/10 text-white placeholder:text-muted-foreground"
                />
              </div>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1.5 block flex items-center gap-1"><Mail className="w-3 h-3" /> E-mail</label>
              <Input
                placeholder="email@exemplo.com"
                type="email"
                value={form.email}
                onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                className="bg-white/5 border-white/10 text-white placeholder:text-muted-foreground"
              />
            </div>
            <div className="flex gap-3 pt-2">
              <Button variant="ghost" className="flex-1 border border-white/10 text-muted-foreground hover:text-white" onClick={() => setIsOpen(false)}>
                Cancelar
              </Button>
              <Button
                className="flex-1 bg-violet-600 hover:bg-violet-500 text-white"
                onClick={handleSubmit}
                disabled={createMutation.isPending || updateMutation.isPending}
              >
                {editing ? "Salvar" : "Cadastrar"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}

function EmployeeCard({ emp, onEdit, onDelete, onToggle }: {
  emp: Employee;
  onEdit: (e: Employee) => void;
  onDelete: (id: number) => void;
  onToggle: (e: Employee) => void;
}) {
  const role = getRoleInfo(emp.role);
  const perms = rolePermissions(emp.role);
  return (
    <Card className={`border-white/10 bg-white/5 backdrop-blur-sm transition-all hover:bg-white/8 ${!emp.active ? "opacity-50" : ""}`}>
      <CardContent className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-semibold text-white truncate">{emp.name}</p>
            <span className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full border mt-1 ${role.color}`}>
              <ShieldCheck className="w-3 h-3" />
              {role.label}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button onClick={() => onToggle(emp)} className="p-1.5 rounded-lg hover:bg-white/10 transition-colors" title={emp.active ? "Desativar" : "Ativar"}>
              {emp.active
                ? <ToggleRight className="w-5 h-5 text-emerald-400" />
                : <ToggleLeft className="w-5 h-5 text-muted-foreground" />
              }
            </button>
            <button onClick={() => onEdit(emp)} className="p-1.5 rounded-lg hover:bg-white/10 transition-colors">
              <Pencil className="w-4 h-4 text-muted-foreground hover:text-white" />
            </button>
            <button onClick={() => onDelete(emp.id)} className="p-1.5 rounded-lg hover:bg-red-500/10 transition-colors">
              <Trash2 className="w-4 h-4 text-muted-foreground hover:text-red-400" />
            </button>
          </div>
        </div>
        {(emp.phone || emp.email) && (
          <div className="space-y-1">
            {emp.phone && <p className="text-xs text-muted-foreground flex items-center gap-1.5"><Phone className="w-3 h-3" />{emp.phone}</p>}
            {emp.email && <p className="text-xs text-muted-foreground flex items-center gap-1.5 truncate"><Mail className="w-3 h-3" />{emp.email}</p>}
          </div>
        )}
        <div className="pt-1 border-t border-white/5">
          <p className="text-xs text-muted-foreground leading-relaxed">{perms.join(" · ") || "—"}</p>
        </div>
      </CardContent>
    </Card>
  );
}
