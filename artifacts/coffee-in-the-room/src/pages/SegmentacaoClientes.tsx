import { customFetch } from "@workspace/api-client-react";
import { useMemo, useState } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useQuery } from "@tanstack/react-query";
import { useListSales } from "@workspace/api-client-react";
import { Users, Star, TrendingUp, TrendingDown, Clock, MessageCircle, Download } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include" }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface Client { id: number; name: string; phone: string | null; email: string | null; createdAt?: string; }

interface RFMProfile {
  id: number; name: string; phone: string | null; email: string | null;
  recency: number; frequency: number; monetary: number;
  rScore: number; fScore: number; mScore: number; totalScore: number;
  segment: string; segmentColor: string; segmentBg: string;
  lastPurchase: string | null; totalPurchases: number; avgTicket: number;
}

const SEGMENTS = [
  { key: "champions", label: "🏆 Campeões", desc: "Compraram recentemente, frequente, alto valor", color: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/20", minScore: 12 },
  { key: "loyal", label: "⭐ Fiéis", desc: "Alta frequência e valor, não tão recentes", color: "text-blue-400", bg: "bg-blue-400/10 border-blue-400/20", minScore: 9 },
  { key: "potential", label: "🚀 Potenciais", desc: "Recentes com potencial de crescimento", color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20", minScore: 7 },
  { key: "at_risk", label: "⚠️ Em Risco", desc: "Compraram bastante mas sumiu recentemente", color: "text-orange-400", bg: "bg-orange-400/10 border-orange-400/20", minScore: 4 },
  { key: "lost", label: "💤 Perdidos", desc: "Não compram há muito tempo, baixo valor", color: "text-red-400", bg: "bg-red-400/10 border-red-400/20", minScore: 0 },
];

function getSegment(total: number) {
  if (total >= 12) return SEGMENTS[0];
  if (total >= 9) return SEGMENTS[1];
  if (total >= 7) return SEGMENTS[2];
  if (total >= 4) return SEGMENTS[3];
  return SEGMENTS[4];
}

function scoreR(days: number) {
  if (days <= 7) return 5; if (days <= 30) return 4; if (days <= 90) return 3;
  if (days <= 180) return 2; return 1;
}
function scoreF(count: number) {
  if (count >= 20) return 5; if (count >= 10) return 4; if (count >= 5) return 3;
  if (count >= 2) return 2; return 1;
}
function scoreM(value: number, max: number) {
  if (!max) return 1;
  const pct = value / max;
  if (pct >= 0.8) return 5; if (pct >= 0.6) return 4; if (pct >= 0.4) return 3;
  if (pct >= 0.2) return 2; return 1;
}

export default function SegmentacaoClientes() {
  const [activeSegment, setActiveSegment] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"score" | "monetary" | "frequency" | "recency">("score");

  const { data: clients = [] } = useQuery<Client[]>({ queryKey: ["clients"], queryFn: () => apiFetch("/api/clients") });
  const { data: sales = [] } = useListSales();

  const rfmProfiles = useMemo((): RFMProfile[] => {
    const today = new Date();
    const clientStats: Record<number, { frequency: number; monetary: number; lastDate: string | null }> = {};

    (clients as Client[]).forEach(c => {
      clientStats[c.id] = { frequency: 0, monetary: 0, lastDate: null };
    });

    (sales as any[]).forEach(s => {
      if (!s.clientId) return;
      if (!clientStats[s.clientId]) clientStats[s.clientId] = { frequency: 0, monetary: 0, lastDate: null };
      clientStats[s.clientId].frequency += 1;
      clientStats[s.clientId].monetary += parseFloat(s.totalValue) || 0;
      const d = s.rawDate || s.date;
      if (!clientStats[s.clientId].lastDate || d > clientStats[s.clientId].lastDate!) {
        clientStats[s.clientId].lastDate = d;
      }
    });

    const maxMonetary = Math.max(...Object.values(clientStats).map(s => s.monetary), 1);

    return (clients as Client[])
      .filter(c => clientStats[c.id]?.frequency > 0)
      .map(c => {
        const stats = clientStats[c.id];
        const lastDate = stats.lastDate ? new Date(stats.lastDate) : null;
        const recencyDays = lastDate ? Math.floor((today.getTime() - lastDate.getTime()) / 86400000) : 999;
        const rS = scoreR(recencyDays);
        const fS = scoreF(stats.frequency);
        const mS = scoreM(stats.monetary, maxMonetary);
        const total = rS + fS + mS;
        const seg = getSegment(total);
        return {
          id: c.id, name: c.name, phone: c.phone, email: c.email,
          recency: recencyDays, frequency: stats.frequency, monetary: stats.monetary,
          rScore: rS, fScore: fS, mScore: mS, totalScore: total,
          segment: seg.key, segmentColor: seg.color, segmentBg: seg.bg,
          lastPurchase: stats.lastDate, totalPurchases: stats.frequency,
          avgTicket: stats.frequency ? stats.monetary / stats.frequency : 0,
        };
      })
      .sort((a, b) => {
        if (sortBy === "score") return b.totalScore - a.totalScore;
        if (sortBy === "monetary") return b.monetary - a.monetary;
        if (sortBy === "frequency") return b.frequency - a.frequency;
        return a.recency - b.recency;
      });
  }, [clients, sales, sortBy]);

  const filtered = activeSegment === "all" ? rfmProfiles : rfmProfiles.filter(c => c.segment === activeSegment);

  const segCounts = useMemo(() => {
    const m: Record<string, number> = {};
    rfmProfiles.forEach(p => { m[p.segment] = (m[p.segment] || 0) + 1; });
    return m;
  }, [rfmProfiles]);

  function exportCSV() {
    const rows = [
      ["Nome", "Segmento", "Recência (dias)", "Frequência", "Valor Total", "Ticket Médio", "Última Compra", "Score"],
      ...filtered.map(c => {
        const seg = SEGMENTS.find(s => s.key === c.segment);
        return [c.name, seg?.label || c.segment, c.recency, c.frequency, c.monetary.toFixed(2), c.avgTicket.toFixed(2), c.lastPurchase || "", c.totalScore];
      }),
    ];
    const blob = new Blob([rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "segmentacao-clientes.csv"; a.click();
  }

  const makeWAMsg = (client: RFMProfile) => {
    const seg = SEGMENTS.find(s => s.key === client.segment);
    if (!client.phone) return null;
    const msgs: Record<string, string> = {
      at_risk: `Olá ${client.name}! Sentimos sua falta! 😊 Temos novidades esperando por você. Que tal uma visitinha?`,
      lost: `Olá ${client.name}! Faz tempo que não te vemos por aqui. Gostaríamos de te apresentar nossas novidades! 🎁`,
      potential: `Olá ${client.name}! Você é um dos nossos clientes favoritos! Temos uma oferta especial para você. 🌟`,
      champions: `Olá ${client.name}! Você é incrível! Como nosso cliente VIP, temos uma surpresa especial para você! 🏆`,
      loyal: `Olá ${client.name}! Obrigado pela sua fidelidade! Preparamos algo especial para você. ⭐`,
    };
    const msg = msgs[client.segment] || `Olá ${client.name}! Temos novidades para você!`;
    const phone = client.phone.replace(/\D/g, "");
    return `https://wa.me/55${phone}?text=${encodeURIComponent(msg)}`;
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <Users className="w-8 h-8 text-indigo-400" /> Segmentação RFM
            </h1>
            <p className="text-muted-foreground text-sm mt-1">
              {rfmProfiles.length} clientes segmentados por Recência, Frequência e Valor Monetário
            </p>
          </div>
          <Button variant="outline" className="border-white/10 text-muted-foreground hover:text-white" onClick={exportCSV}>
            <Download className="w-4 h-4 mr-2" /> Exportar CSV
          </Button>
        </div>

        {/* Segment cards */}
        <div className="grid grid-cols-5 gap-3">
          {SEGMENTS.map(s => (
            <button key={s.key}
              onClick={() => setActiveSegment(activeSegment === s.key ? "all" : s.key)}
              className={cn("p-3 rounded-xl border text-left transition-all hover:scale-[1.02]", s.bg,
                activeSegment === s.key ? "ring-2 ring-white/20" : "")}>
              <p className="text-sm font-bold text-white">{s.label}</p>
              <p className={cn("text-2xl font-bold mt-1", s.color)}>{segCounts[s.key] || 0}</p>
              <p className="text-xs text-muted-foreground mt-1 leading-snug">{s.desc}</p>
            </button>
          ))}
        </div>

        {/* Sort */}
        <div className="flex items-center gap-3 flex-wrap">
          <p className="text-xs text-muted-foreground">Ordenar por:</p>
          {[["score", "Score RFM"], ["monetary", "Valor Total"], ["frequency", "Frequência"], ["recency", "Recência"]].map(([k, v]) => (
            <Button key={k} size="sm" variant={sortBy === k ? "default" : "outline"}
              className={sortBy !== k ? "border-white/10 text-muted-foreground" : ""}
              onClick={() => setSortBy(k as any)}>{v}</Button>
          ))}
          <p className="text-xs text-muted-foreground ml-auto">{filtered.length} clientes</p>
        </div>

        {/* Client list */}
        <Card className="bg-black/20 border-white/5">
          <CardContent className="p-4">
            <div className="space-y-1 max-h-[60vh] overflow-y-auto pr-1">
              {filtered.length === 0 && (
                <div className="py-12 text-center text-muted-foreground">
                  <Users className="w-10 h-10 mx-auto mb-3 opacity-20" />
                  <p>Nenhum cliente com compras neste segmento.</p>
                  <p className="text-xs mt-1">Registre vendas associadas a clientes para ver a segmentação.</p>
                </div>
              )}
              {filtered.map(c => {
                const seg = SEGMENTS.find(s => s.key === c.segment)!;
                const waLink = makeWAMsg(c);
                return (
                  <div key={c.id} className="flex items-center gap-3 py-2.5 px-3 rounded-xl hover:bg-white/5 transition-colors">
                    <div className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center shrink-0">
                      <span className="text-sm font-bold text-white">{c.name.charAt(0).toUpperCase()}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm text-white font-medium truncate">{c.name}</p>
                        <span className={cn("text-xs px-1.5 py-0.5 rounded-full border shrink-0", seg.bg, seg.color)}>
                          {seg.label}
                        </span>
                      </div>
                      <div className="flex gap-3 mt-0.5">
                        <span className="text-xs text-muted-foreground flex items-center gap-1">
                          <Clock className="w-3 h-3" />{c.recency}d atrás
                        </span>
                        <span className="text-xs text-muted-foreground">{c.frequency}x compras</span>
                        <span className="text-xs text-emerald-400">{formatCurrency(c.monetary)}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right hidden sm:block">
                        <p className="text-xs text-muted-foreground">Score</p>
                        <div className="flex gap-0.5">
                          {[c.rScore, c.fScore, c.mScore].map((s, i) => (
                            <div key={i} className={cn("w-5 h-5 rounded text-xs flex items-center justify-center font-bold",
                              s >= 4 ? "bg-emerald-500/20 text-emerald-400" : s >= 3 ? "bg-yellow-500/20 text-yellow-400" : "bg-red-500/20 text-red-400")}>
                              {s}
                            </div>
                          ))}
                        </div>
                      </div>
                      {waLink && (
                        <a href={waLink} target="_blank" rel="noopener noreferrer"
                          className="w-8 h-8 rounded-full bg-green-500/10 border border-green-500/20 flex items-center justify-center hover:bg-green-500/20 transition-colors">
                          <MessageCircle className="w-4 h-4 text-green-400" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}
