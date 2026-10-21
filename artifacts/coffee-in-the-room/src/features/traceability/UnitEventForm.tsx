import { useMemo, useState } from "react";
import { getGetTraceWorkspaceQueryKey, useGetTraceWorkspace, type TraceUnit, type TraceWorkspaceData } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { EVENT_LABEL, allowedEvents, isAvailable, localToIsoOffset, nowLocal, type Runner } from "./lib";
import { ErrorNote, Field, inputCls } from "./ui";

export function UnitEventForm({ unit, ws, runner, onDone }: { unit: TraceUnit; ws: TraceWorkspaceData; runner: Runner; onDone: () => void }) {
  const types = useMemo(() => (ws.permissions.operate ? allowedEvents(unit, ws.permissions.release) : []), [unit, ws]);
  const [type, setType] = useState(types[0] ?? "");
  const [reason, setReason] = useState("");
  const [when, setWhen] = useState(nowLocal());
  const [osId, setOsId] = useState("");
  const [vehicleId, setVehicleId] = useState("");
  const [tech, setTech] = useState("");
  const [repId, setRepId] = useState("");
  const [location, setLocation] = useState("");
  const [repSearch, setRepSearch] = useState("");
  const [repPage, setRepPage] = useState(1);
  const repParams = { partId: unit.partId, status: "in_stock", q: repSearch.trim() || undefined, page: repPage };
  const repQ = useGetTraceWorkspace(ws.workspaceId, repParams, {
    query: { queryKey: getGetTraceWorkspaceQueryKey(ws.workspaceId, repParams), enabled: type === "replace", placeholderData: (p) => p },
  });

  const lotBlockedOnly = unit.lotBlocked && !unit.unitBlocked;
  if (!ws.permissions.operate) return <p className="text-xs text-muted-foreground">Seu perfil é somente de consulta.</p>;
  if (types.length === 0)
    return <p className="text-xs text-muted-foreground">Nenhuma ação disponível para esta unidade{lotBlockedOnly ? "; o bloqueio está no lote" : ""}.</p>;

  const needsOs = type === "install";
  const orders = ws.orders.filter((o) => o.status !== "cancelled" && o.clientId != null);
  const order = orders.find((o) => String(o.id) === osId);
  const vehicles = order ? ws.vehicles.filter((v) => v.clientId === order.clientId) : [];
  const replacements = (repQ.data?.units ?? []).filter((u) => u.id !== unit.id && isAvailable(u));
  const repPages = Math.max(1, Math.ceil((repQ.data?.total ?? 0) / (repQ.data?.pageSize || 50)));
  const techNames = ws.technicians.map((t) => t.name);

  const valid =
    reason.trim().length > 0 &&
    (type !== "install" || (osId && vehicleId && tech.trim() && when)) &&
    (type !== "replace" || (repId && tech.trim())) &&
    (type !== "move" || location.trim());

  const submit = async () => {
    const payload: Record<string, unknown> = { unitId: unit.id, type, reason: reason.trim() };
    const iso = localToIsoOffset(when);
    if (iso) payload.happenedAt = iso;
    if (type === "install") Object.assign(payload, { serviceOrderId: Number(osId), vehicleId: Number(vehicleId), technicianName: tech.trim() });
    if (type === "replace") Object.assign(payload, { replacementUnitId: Number(repId), technicianName: tech.trim() });
    if (type === "move" && location.trim()) payload.location = location.trim();
    if (await runner.run("unit_event", payload)) { setReason(""); onDone(); }
  };

  return (
    <div className="space-y-3">
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Ação">
          <select className={inputCls} value={type} onChange={(e) => { setType(e.target.value); runner.reset(); }} data-testid="select-event-type">
            {types.map((t) => <option key={t} value={t}>{EVENT_LABEL[t]}</option>)}
          </select>
        </Field>
        <Field label="Data e hora">
          <input type="datetime-local" className={inputCls} value={when} onChange={(e) => setWhen(e.target.value)} data-testid="input-event-when" />
        </Field>
      </div>
      {needsOs && (
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Ordem de serviço" hint="Somente OS não canceladas e com cliente vinculado.">
            <select className={inputCls} value={osId} onChange={(e) => { setOsId(e.target.value); setVehicleId(""); }} data-testid="select-event-os">
              <option value="">Selecione</option>
              {orders.map((o) => <option key={o.id} value={o.id}>{o.orderNumber} · {o.clientName}</option>)}
            </select>
          </Field>
          <Field label="Veículo do cliente" hint={osId && vehicles.length === 0 ? "Este cliente não tem veículo cadastrado." : undefined}>
            <select className={inputCls} value={vehicleId} onChange={(e) => setVehicleId(e.target.value)} disabled={!osId} data-testid="select-event-vehicle">
              <option value="">Selecione</option>
              {vehicles.map((v) => <option key={v.id} value={v.id}>{v.plate} · {v.model}</option>)}
            </select>
          </Field>
        </div>
      )}
      {type === "replace" && (
        <Field label="Unidade substituta" hint="Mesma peça, disponível. Herda OS e veículo da unidade atual.">
          <div className="flex gap-2 mb-2">
            <input className={inputCls} placeholder="Buscar série ou lote" value={repSearch} onChange={(e) => { setRepSearch(e.target.value); setRepPage(1); }} data-testid="input-replacement-search" />
            <Button type="button" size="sm" variant="outline" className="border-white/10" disabled={repPage <= 1} onClick={() => setRepPage(repPage - 1)}>&lt;</Button>
            <span className="text-xs text-muted-foreground self-center whitespace-nowrap">{repPage}/{repPages}</span>
            <Button type="button" size="sm" variant="outline" className="border-white/10" disabled={repPage >= repPages} onClick={() => setRepPage(repPage + 1)}>&gt;</Button>
          </div>
          {repQ.isError && <span className="text-xs text-red-300 block mb-1">Falha ao carregar candidatas.</span>}
          {!repQ.isLoading && replacements.length === 0 && <span className="text-xs text-amber-300 block mb-1">Nenhuma unidade disponível nesta busca.</span>}
          <select className={inputCls} value={repId} onChange={(e) => setRepId(e.target.value)} data-testid="select-event-replacement">
            <option value="">Selecione</option>
            {replacements.map((u) => <option key={u.id} value={u.id}>{u.internalSerial} · lote {u.lotCode}</option>)}
          </select>
        </Field>
      )}
      {(type === "install" || type === "replace") && (
        <Field label="Técnico responsável">
          <input list="trace-techs" className={inputCls} value={tech} onChange={(e) => setTech(e.target.value)} data-testid="input-event-tech" />
          <datalist id="trace-techs">{techNames.map((n) => <option key={n} value={n} />)}</datalist>
        </Field>
      )}
      {type === "move" && (
        <Field label="Novo local"><input className={inputCls} value={location} onChange={(e) => setLocation(e.target.value)} data-testid="input-event-location" /></Field>
      )}
      <Field label="Motivo (obrigatório)">
        <textarea className={inputCls + " h-20 resize-none"} value={reason} onChange={(e) => setReason(e.target.value)} data-testid="input-event-reason" />
      </Field>
      {runner.error && <ErrorNote message={runner.error} />}
      <Button className="w-full" disabled={!valid || runner.pending} onClick={submit} data-testid="button-submit-event">
        {runner.pending ? "Registrando..." : `Registrar ${EVENT_LABEL[type]?.toLowerCase()}`}
      </Button>
    </div>
  );
}
