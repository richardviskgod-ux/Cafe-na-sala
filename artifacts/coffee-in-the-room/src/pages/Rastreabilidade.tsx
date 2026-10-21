import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { keepPreviousData } from "@tanstack/react-query";
import { PackagePlus, ScanLine, Truck, FileText, Car, ShieldAlert, ShieldCheck } from "lucide-react";
import {
  exportTraceReport, getGetTraceWorkspaceQueryKey, useGetTraceWorkspace, useGetTraceWorkspaces,
  type TracePart, type TraceUnit,
} from "@workspace/api-client-react";
import { DashboardLayout } from "./DashboardLayout";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { buildParams, emptyFilters, errMsg, EVENT_LABEL, ROLE_LABEL, useTraceRunner, type Filters } from "@/features/traceability/lib";
import { Empty, ErrorNote, Panel, Pill, fmtDateTime, fmtDay, money } from "@/features/traceability/ui";
import { FiltersBar } from "@/features/traceability/FiltersBar";
import { UnitsTable } from "@/features/traceability/UnitsTable";
import { UnitDetailSheet } from "@/features/traceability/UnitDetailSheet";
import { ScannerDialog } from "@/features/traceability/ScannerDialog";
import { PartDialog } from "@/features/traceability/PartDialog";
import { PartsLots } from "@/features/traceability/PartsLots";
import { ReceiveDialog } from "@/features/traceability/ReceiveDialog";
import { InvoiceDialog, SupplierDialog, VehicleDialog } from "@/features/traceability/RegistryDialogs";
import { AccessPanel } from "@/features/traceability/AccessPanel";

const WS_KEY = "trace-workspace";
type Dlg = null | "part" | "supplier" | "invoice" | "vehicle" | "receive";

export default function Rastreabilidade() {
  const { toast } = useToast();
  const workspaces = useGetTraceWorkspaces({ query: { queryKey: ["/api/traceability/workspaces"], refetchInterval: 30000, refetchOnWindowFocus: true } });
  const [wsId, setWsId] = useState<string>(() => localStorage.getItem(WS_KEY) ?? "");
  const list = workspaces.data ?? [];
  useEffect(() => {
    if (list.length && !list.some((w) => w.id === wsId)) setWsId(list[0].id);
  }, [list, wsId]);
  useEffect(() => { if (wsId) localStorage.setItem(WS_KEY, wsId); }, [wsId]);

  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const params = useMemo(() => buildParams(filters), [filters]);
  const q = useGetTraceWorkspace(wsId, params, {
    query: {
      queryKey: getGetTraceWorkspaceQueryKey(wsId, params),
      enabled: !!wsId, refetchInterval: 30000, refetchOnWindowFocus: true, placeholderData: keepPreviousData,
    },
  });
  const ws = q.data;
  const runner = useTraceRunner(wsId);
  const [dlg, setDlg] = useState<Dlg>(null);
  const [editPart, setEditPart] = useState<TracePart | null>(null);
  const [unitId, setUnitId] = useState<number | null>(null);
  const [scanOpen, setScanOpen] = useState(false);
  const [exporting, setExporting] = useState<"units" | "events" | null>(null);
  const pendingScan = useRef<string | null>(null);

  const openDlg = (d: Dlg) => { runner.reset(); setDlg(d); };

  const handleScan = (raw: string) => {
    setScanOpen(false);
    const v = raw.trim().replace(/^YUKI:UNIT:/i, "");
    pendingScan.current = v;
    setFilters({ ...emptyFilters, q: v });
    toast({ title: "Código lido", description: v });
  };
  useEffect(() => {
    const v = pendingScan.current;
    if (!v || !ws || q.isPlaceholderData) return;
    pendingScan.current = null;
    const m = ws.units.filter((u) => u.internalSerial === v || u.manufacturerSerial === v);
    if (m.length === 1) setUnitId(m[0].id);
    else if (ws.units.length === 0) toast({ title: "Nenhuma unidade encontrada", description: v, variant: "destructive" });
  }, [ws, q.isPlaceholderData, toast]);

  const doExport = async (kind: "units" | "events") => {
    setExporting(kind);
    try {
      const { page: _p, ...rest } = params as Record<string, unknown>;
      void _p;
      const res = await exportTraceReport(wsId, { ...rest, kind });
      const text = typeof res === "string" ? res : JSON.stringify(res);
      const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url; a.download = `rastreabilidade-${kind}-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
    } catch (e) {
      toast({ title: "Falha ao gerar o CSV", description: errMsg(e), variant: "destructive" });
    } finally { setExporting(null); }
  };

  const hasFilters = JSON.stringify(buildParams({ ...filters, page: 1 })) !== "{}";
  const ownId = list.find((w) => w.role === "owner")?.id;
  const stats = ws
    ? [["Unidades", ws.stats.total, "text-white"], ["Disponíveis", ws.stats.available, "text-emerald-300"], ["Instaladas", ws.stats.installed, "text-primary"], ["Bloqueadas", ws.stats.blocked, "text-red-300"], ["Vencidas", ws.stats.expired, "text-amber-300"]] as const
    : [];

  return (
    <DashboardLayout>
      <div className="space-y-5">
        <header className="relative overflow-hidden rounded-3xl border border-primary/25 bg-gradient-to-br from-primary/20 via-[#1a0a2e] to-transparent p-5 md:p-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-xl">
              <p className="text-[11px] uppercase tracking-[0.22em] text-primary/80">Yuki Tecnologia · Rastreabilidade automotiva</p>
              <h1 className="text-3xl md:text-4xl font-display font-bold text-white mt-1">Qual peça entrou em qual veículo</h1>
              <p className="text-sm text-muted-foreground mt-2">Cada unidade tem série interna, lote, nota de entrada, OS, placa e técnico registrados em um histórico que não se apaga.</p>
            </div>
            <div className="flex flex-col gap-2 min-w-[220px]">
              {list.length > 0 && (
                <select value={wsId} onChange={(e) => { setWsId(e.target.value); setFilters(emptyFilters); setUnitId(null); }}
                  className="min-h-10 rounded-lg bg-black/40 border border-white/10 px-3 text-sm text-white" aria-label="Oficina" data-testid="select-workspace">
                  {list.map((w) => <option key={w.id} value={w.id}>{w.label} · {ROLE_LABEL[w.role]}</option>)}
                </select>
              )}
              <div className="flex gap-2">
                {ws?.permissions.operate && <Button className="flex-1" onClick={() => openDlg("receive")} data-testid="button-receive"><PackagePlus className="w-4 h-4 mr-2" /> Receber peças</Button>}
                <Button variant="outline" className="border-primary/40 text-primary" onClick={() => setScanOpen(true)} aria-label="Ler código" data-testid="button-scan-header"><ScanLine className="w-4 h-4" /></Button>
              </div>
            </div>
          </div>
        </header>

        {workspaces.isError && <ErrorNote message="Não foi possível carregar as oficinas." onRetry={() => workspaces.refetch()} />}
        {workspaces.isLoading && <Skeleton className="h-40 w-full" />}
        {workspaces.isSuccess && list.length === 0 && <Empty title="Nenhuma oficina disponível" text="Peça ao proprietário o seu acesso informando o ID da sua conta." />}
        {q.isError && <ErrorNote message={errMsg(q.error)} onRetry={() => q.refetch()} />}
        {wsId && q.isLoading && <Skeleton className="h-64 w-full" />}

        {ws && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              {stats.map(([l, v, c]) => (
                <div key={l} className="rounded-2xl border border-white/10 bg-black/20 px-4 py-3">
                  <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{l}</p>
                  <p className={`text-2xl font-display font-bold ${c}`} data-testid={`stat-${l.toLowerCase()}`}>{v}</p>
                </div>
              ))}
            </div>

            <div className={`rounded-2xl border px-4 py-3 text-sm flex items-start gap-3 ${ws.recall.available ? "border-emerald-400/25 bg-emerald-400/5" : "border-amber-400/25 bg-amber-400/5"}`} data-testid="panel-recall">
              {ws.recall.available ? <ShieldCheck className="w-5 h-5 text-emerald-300 shrink-0" /> : <ShieldAlert className="w-5 h-5 text-amber-300 shrink-0" />}
              <div>
                <p className="text-white font-medium">{ws.recall.available ? "Consulta de recall disponível" : "Consulta de recall indisponível"}</p>
                <p className="text-xs text-muted-foreground">{ws.recall.message}{!ws.recall.available && " Nenhuma integração autorizada está configurada; nenhuma conformidade é afirmada."}</p>
              </div>
            </div>

            <Tabs defaultValue="units">
              <TabsList className="bg-black/30 border border-white/10 flex-wrap h-auto">
                <TabsTrigger value="units" data-testid="tab-units">Unidades</TabsTrigger>
                <TabsTrigger value="parts" data-testid="tab-parts">Peças e lotes</TabsTrigger>
                <TabsTrigger value="registry" data-testid="tab-registry">Cadastros</TabsTrigger>
                <TabsTrigger value="activity" data-testid="tab-activity">Atividade</TabsTrigger>
                <TabsTrigger value="access" data-testid="tab-access">Acesso</TabsTrigger>
              </TabsList>

              <TabsContent value="units" className="space-y-4 mt-4">
                <Panel>
                  <FiltersBar ws={ws} filters={filters} onChange={setFilters} onScan={() => setScanOpen(true)} onExport={doExport} exporting={exporting} />
                </Panel>
                <UnitsTable units={ws.units} total={ws.total} page={ws.page} pageSize={ws.pageSize} hasFilters={hasFilters}
                  onOpen={(u: TraceUnit) => setUnitId(u.id)} onPage={(p) => setFilters({ ...filters, page: p })} />
              </TabsContent>

              <TabsContent value="parts" className="mt-4">
                <PartsLots ws={ws} runner={runner} onNewPart={() => { setEditPart(null); openDlg("part"); }} onEditPart={(p) => { setEditPart(p); openDlg("part"); }} />
              </TabsContent>

              <TabsContent value="registry" className="mt-4 grid lg:grid-cols-3 gap-4">
                <Panel title={`Fornecedores (${ws.suppliers.length})`} action={ws.permissions.manage && <Button size="sm" onClick={() => openDlg("supplier")} data-testid="button-new-supplier"><Truck className="w-4 h-4 mr-1" /> Novo</Button>}>
                  {ws.suppliers.length === 0 ? <Empty title="Sem fornecedores" /> : <ul className="space-y-1.5 text-sm">{ws.suppliers.map((s) => <li key={s.id} className="text-white/90 border-b border-white/5 pb-1.5">{s.name}</li>)}</ul>}
                </Panel>
                <Panel title={`Notas de entrada (${ws.invoices.length})`} action={ws.permissions.manage && <Button size="sm" onClick={() => openDlg("invoice")} data-testid="button-new-invoice"><FileText className="w-4 h-4 mr-1" /> Nova</Button>}>
                  {ws.invoices.length === 0 ? <Empty title="Sem notas" text="Metadados fiscais; sem validação SEFAZ." /> : (
                    <ul className="space-y-2 text-sm">{ws.invoices.map((i) => (
                      <li key={i.id} className="border-b border-white/5 pb-1.5"><p className="text-white font-mono">{i.number}/{i.series}</p><p className="text-[11px] text-muted-foreground">{ws.suppliers.find((s) => s.id === i.supplierId)?.name} · {fmtDay(i.issuedAt)} · {money(i.total)}</p></li>
                    ))}</ul>
                  )}
                </Panel>
                <Panel title={`Veículos (${ws.vehicles.length})`} action={ws.permissions.manage && <Button size="sm" onClick={() => openDlg("vehicle")} data-testid="button-new-vehicle"><Car className="w-4 h-4 mr-1" /> Novo</Button>}>
                  {ws.vehicles.length === 0 ? (
                    <Empty title="Sem veículos" text={ws.clients.length === 0 ? "Cadastre um cliente antes." : undefined} />
                  ) : (
                    <ul className="space-y-2 text-sm">{ws.vehicles.map((v) => (
                      <li key={v.id} className="border-b border-white/5 pb-1.5"><p className="text-white"><span className="font-mono">{v.plate}</span> · {v.model}</p><p className="text-[11px] text-muted-foreground">{v.clientName} · {v.vin}</p></li>
                    ))}</ul>
                  )}
                  {ws.clients.length === 0 && <Link href="/clients" className="text-xs underline text-primary mt-2 inline-block">Ir para clientes</Link>}
                </Panel>
              </TabsContent>

              <TabsContent value="activity" className="mt-4">
                <Panel title="Eventos recentes">
                  {ws.recentEvents.length === 0 ? <Empty title="Sem eventos" /> : (
                    <ol className="space-y-3">
                      {ws.recentEvents.map((e) => (
                        <li key={e.id} className="flex gap-3 text-sm" data-testid={`recent-event-${e.id}`}>
                          <Pill tone="info">{EVENT_LABEL[e.type] ?? e.type}</Pill>
                          <div className="min-w-0 flex-1">
                            <p className="text-white/90">{e.reason}</p>
                            <p className="text-[11px] text-muted-foreground">{fmtDateTime(e.happenedAt)} · {e.actorName}</p>
                          </div>
                          {e.unitId && <button className="text-xs text-primary underline shrink-0" onClick={() => setUnitId(e.unitId ?? null)}>Abrir</button>}
                        </li>
                      ))}
                    </ol>
                  )}
                </Panel>
              </TabsContent>

              <TabsContent value="access" className="mt-4">
                <AccessPanel ws={ws} ownId={ownId} runner={runner} />
              </TabsContent>
            </Tabs>

            <UnitDetailSheet ws={ws} unitId={unitId} runner={runner} onClose={() => setUnitId(null)} />
            {dlg === "part" && <PartDialog ws={ws} part={editPart} runner={runner} onClose={() => setDlg(null)} />}
            {dlg === "supplier" && <SupplierDialog ws={ws} runner={runner} onClose={() => setDlg(null)} />}
            {dlg === "invoice" && <InvoiceDialog ws={ws} runner={runner} onClose={() => setDlg(null)} />}
            {dlg === "vehicle" && <VehicleDialog ws={ws} runner={runner} onClose={() => setDlg(null)} />}
            {dlg === "receive" && <ReceiveDialog ws={ws} runner={runner} onClose={() => setDlg(null)} />}
          </>
        )}
        <ScannerDialog open={scanOpen} onClose={() => setScanOpen(false)} onResult={handleScan} />
      </div>
    </DashboardLayout>
  );
}
