import { useState } from "react";
import { Copy, UserMinus } from "lucide-react";
import type { TraceWorkspaceData } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { ROLE_LABEL, type Runner } from "./lib";
import { Empty, ErrorNote, Field, Panel, Pill, inputCls } from "./ui";

export function AccessPanel({ ws, ownId, runner }: { ws: TraceWorkspaceData; ownId?: string; runner: Runner }) {
  const { toast } = useToast();
  const [identity, setIdentity] = useState("");
  const [role, setRole] = useState("technician");
  const copy = async (v: string) => {
    try { await navigator.clipboard.writeText(v); toast({ title: "ID copiado" }); } catch { toast({ title: "Não foi possível copiar", variant: "destructive" }); }
  };
  const idRow = (label: string, v: string, tid: string) => (
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1"><p className="text-[11px] text-muted-foreground">{label}</p><p className="font-mono text-xs text-primary break-all" data-testid={tid}>{v}</p></div>
      <Button size="icon" variant="outline" className="h-8 w-8 border-white/10 shrink-0" onClick={() => copy(v)} aria-label={`Copiar ${label}`}><Copy className="w-4 h-4" /></Button>
    </div>
  );
  return (
    <div className="grid lg:grid-cols-2 gap-4">
      <Panel title="Identificação para colaboração">
        <div className="space-y-3">
          {idRow("ID desta oficina", ws.workspaceId, "text-workspace-id")}
          {ownId && idRow("Seu ID de conta", ownId, "text-own-id")}
          <p className="text-xs text-muted-foreground">Estes perfis compartilham somente a rastreabilidade, não o restante do aplicativo.</p>
        </div>
      </Panel>
      <Panel title={`Membros (${ws.members.length})`}>
        {ws.members.length === 0 ? <Empty title="Nenhum membro convidado" /> : (
          <ul className="space-y-2">
            {ws.members.map((m) => (
              <li key={m.id} className="flex items-center gap-3 rounded-xl bg-white/[0.03] border border-white/5 p-3" data-testid={`member-${m.id}`}>
                <div className="flex-1 min-w-0"><p className="text-sm text-white truncate">{m.name}</p><p className="text-[11px] text-muted-foreground truncate">{m.email ?? m.memberId}</p></div>
                <Pill tone="info">{ROLE_LABEL[m.role]}</Pill>
                {ws.permissions.access && (
                  <Button size="icon" variant="ghost" className="h-8 w-8 text-red-300" disabled={runner.pending} aria-label="Revogar acesso" data-testid={`button-revoke-${m.id}`}
                    onClick={() => { if (window.confirm(`Revogar o acesso de ${m.name}?`)) runner.run("revoke_access", { id: m.id }); }}>
                    <UserMinus className="w-4 h-4" />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>
      {ws.permissions.access && (
        <Panel title="Conceder acesso" className="lg:col-span-2">
          <form className="grid sm:grid-cols-[1fr_200px_auto] gap-3 items-end" onSubmit={async (e) => { e.preventDefault(); if (identity.trim() && (await runner.run("grant_access", { identity: identity.trim(), role }))) setIdentity(""); }}>
            <Field label="ID da conta ou e-mail"><input className={inputCls} value={identity} onChange={(e) => setIdentity(e.target.value)} data-testid="input-grant-identity" /></Field>
            <Field label="Perfil">
              <select className={inputCls} value={role} onChange={(e) => setRole(e.target.value)} data-testid="select-grant-role">
                <option value="manager">Gerente</option><option value="technician">Técnico</option><option value="viewer">Consulta</option>
              </select>
            </Field>
            <Button type="submit" disabled={!identity.trim() || runner.pending} data-testid="button-grant">{runner.pending ? "Salvando..." : "Conceder"}</Button>
          </form>
          {runner.error && <div className="mt-3"><ErrorNote message={runner.error} /></div>}
        </Panel>
      )}
    </div>
  );
}
