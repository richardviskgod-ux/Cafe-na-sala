import { customFetch } from "@workspace/api-client-react";
import { useState, useMemo } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Shield, Search, Clock, User, Tag, ChevronDown, ChevronUp } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

async function apiFetch(path: string) {
  const res = await customFetch(`${BASE}${path}`, { ...({ credentials: "include" }), responseType: "response" });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

interface AuditLog {
  id: number;
  action: string;
  entity: string;
  entityId: string | null;
  description: string;
  details: any;
  createdAt: string;
}

const ACTION_COLORS: Record<string, string> = {
  CREATE: "text-emerald-400 bg-emerald-400/10 border-emerald-400/30",
  UPDATE: "text-blue-400 bg-blue-400/10 border-blue-400/30",
  DELETE: "text-red-400 bg-red-400/10 border-red-400/30",
  LOGIN: "text-violet-400 bg-violet-400/10 border-violet-400/30",
  LOGOUT: "text-slate-400 bg-slate-400/10 border-slate-400/30",
  SALE: "text-yellow-400 bg-yellow-400/10 border-yellow-400/30",
  PAYMENT: "text-emerald-400 bg-emerald-400/10 border-emerald-400/30",
  CANCEL: "text-red-400 bg-red-400/10 border-red-400/30",
};

const ENTITY_LABELS: Record<string, string> = {
  product: "Produto",
  client: "Cliente",
  sale: "Venda",
  cashflow: "Financeiro",
  employee: "Funcionário",
  order: "Ordem de Serviço",
  bill: "Conta",
  quote: "Proposta",
  seller: "Vendedor",
  event: "Calendário",
};

function actionColor(action: string) {
  const key = Object.keys(ACTION_COLORS).find(k => action.toUpperCase().includes(k));
  return key ? ACTION_COLORS[key] : "text-muted-foreground bg-white/5 border-white/10";
}

function formatDate(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export default function Auditoria() {
  const [search, setSearch] = useState("");
  const [filterEntity, setFilterEntity] = useState("all");
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const { data: logs = [], isLoading } = useQuery<AuditLog[]>({
    queryKey: ["audit"],
    queryFn: () => apiFetch("/api/audit"),
  });

  const entities = useMemo(() => {
    const set = new Set(logs.map(l => l.entity));
    return ["all", ...Array.from(set)];
  }, [logs]);

  const filtered = useMemo(() => {
    return logs.filter(l => {
      const matchEntity = filterEntity === "all" || l.entity === filterEntity;
      const matchSearch = !search || l.description.toLowerCase().includes(search.toLowerCase()) || l.action.toLowerCase().includes(search.toLowerCase()) || l.entity.toLowerCase().includes(search.toLowerCase());
      return matchEntity && matchSearch;
    });
  }, [logs, search, filterEntity]);

  const grouped = useMemo(() => {
    const map: Record<string, AuditLog[]> = {};
    filtered.forEach(log => {
      const d = new Date(log.createdAt).toLocaleDateString("pt-BR");
      if (!map[d]) map[d] = [];
      map[d].push(log);
    });
    return Object.entries(map);
  }, [filtered]);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-2xl font-display font-bold text-white flex items-center gap-3">
            <Shield className="w-7 h-7 text-violet-400" />
            Auditoria
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            Histórico completo de todas as ações do sistema
          </p>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-3">
          <div className="border border-white/10 bg-white/5 rounded-xl px-4 py-3">
            <p className="text-xs text-muted-foreground">Total de registros</p>
            <p className="text-2xl font-bold text-white">{logs.length}</p>
          </div>
          <div className="border border-emerald-400/20 bg-emerald-400/5 rounded-xl px-4 py-3">
            <p className="text-xs text-muted-foreground">Criações</p>
            <p className="text-2xl font-bold text-emerald-400">{logs.filter(l => l.action.toUpperCase().includes("CREATE") || l.action.toUpperCase().includes("SALE")).length}</p>
          </div>
          <div className="border border-red-400/20 bg-red-400/5 rounded-xl px-4 py-3">
            <p className="text-xs text-muted-foreground">Exclusões</p>
            <p className="text-2xl font-bold text-red-400">{logs.filter(l => l.action.toUpperCase().includes("DELETE") || l.action.toUpperCase().includes("CANCEL")).length}</p>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Buscar ação, descrição..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="pl-9 bg-white/5 border-white/10 text-white placeholder:text-muted-foreground"
            />
          </div>
          <div className="flex gap-2 flex-wrap">
            {entities.map(e => (
              <button
                key={e}
                onClick={() => setFilterEntity(e)}
                className={cn(
                  "text-xs px-3 py-1.5 rounded-lg border transition-all",
                  filterEntity === e
                    ? "bg-violet-500/20 border-violet-500/40 text-violet-300"
                    : "bg-white/5 border-white/10 text-muted-foreground hover:text-white"
                )}
              >
                {e === "all" ? "Todos" : (ENTITY_LABELS[e] ?? e)}
              </button>
            ))}
          </div>
        </div>

        {/* Logs */}
        {isLoading ? (
          <div className="flex justify-center py-12">
            <div className="w-8 h-8 border-2 border-violet-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : logs.length === 0 ? (
          <Card className="border-white/10 bg-white/5">
            <CardContent className="flex flex-col items-center justify-center py-16 gap-3">
              <Shield className="w-12 h-12 text-muted-foreground" />
              <p className="text-muted-foreground text-center">Nenhum registro de auditoria ainda.<br />As ações do sistema começarão a aparecer aqui.</p>
            </CardContent>
          </Card>
        ) : filtered.length === 0 ? (
          <p className="text-muted-foreground text-center py-10">Nenhum resultado para esta busca.</p>
        ) : (
          <div className="space-y-6">
            {grouped.map(([date, dayLogs]) => (
              <div key={date}>
                <div className="flex items-center gap-3 mb-3">
                  <Clock className="w-4 h-4 text-muted-foreground shrink-0" />
                  <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{date}</span>
                  <div className="flex-1 h-px bg-white/5" />
                  <span className="text-xs text-muted-foreground">{dayLogs.length} registro{dayLogs.length !== 1 ? "s" : ""}</span>
                </div>
                <div className="space-y-2">
                  {dayLogs.map(log => (
                    <div
                      key={log.id}
                      className="border border-white/10 bg-white/5 rounded-xl px-4 py-3 hover:bg-white/8 transition-colors cursor-pointer"
                      onClick={() => setExpandedId(expandedId === log.id ? null : log.id)}
                    >
                      <div className="flex items-center gap-3">
                        <span className={`text-xs font-bold px-2 py-0.5 rounded-full border shrink-0 ${actionColor(log.action)}`}>
                          {log.action}
                        </span>
                        <span className="text-xs text-muted-foreground shrink-0 flex items-center gap-1">
                          <Tag className="w-3 h-3" />
                          {ENTITY_LABELS[log.entity] ?? log.entity}
                        </span>
                        <p className="text-sm text-white flex-1 min-w-0 truncate">{log.description}</p>
                        <span className="text-xs text-muted-foreground shrink-0 hidden sm:block">
                          {new Date(log.createdAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                        </span>
                        {log.details && (
                          expandedId === log.id
                            ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" />
                            : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />
                        )}
                      </div>
                      {expandedId === log.id && log.details && (
                        <div className="mt-3 pt-3 border-t border-white/10">
                          <pre className="text-xs text-muted-foreground font-mono whitespace-pre-wrap">
                            {JSON.stringify(log.details, null, 2)}
                          </pre>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
