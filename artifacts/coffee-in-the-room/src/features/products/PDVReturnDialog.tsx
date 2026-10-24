import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { customFetch, useListProducts } from "@workspace/api-client-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatCurrency } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function request(path: string, body?: unknown) {
  const response = await customFetch(`${BASE}/api${path}`, { responseType: "response", credentials: "include",
    ...(body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Não foi possível concluir");
  return data;
}

export function PDVReturnDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [search, setSearch] = useState(""), [saleId, setSaleId] = useState("");
  const [quantity, setQuantity] = useState("1"), [reason, setReason] = useState("");
  const [replacement, setReplacement] = useState(""), [replacementQty, setReplacementQty] = useState("1");
  const [confirmed, setConfirmed] = useState(false), [busy, setBusy] = useState(false);
  const [error, setError] = useState(""), [result, setResult] = useState("");
  const requests = useRef(new Map<string, string>());
  const queryClient = useQueryClient();
  const salesQuery = useQuery<any[]>({ queryKey: ["pdv-return-sales"], queryFn: () => request("/sales"), enabled: open, staleTime: 0 });
  const returnsQuery = useQuery<any[]>({ queryKey: ["returns"], queryFn: () => request("/returns"), enabled: open, staleTime: 0 });
  const { data: products = [] } = useListProducts();
  const sales = salesQuery.data ?? [], operations = returnsQuery.data ?? [];
  const sale = sales.find(s => String(s.id) === saleId);
  const returned = operations.filter(r => r.saleId === Number(saleId) && r.status === "completed");
  const used = returned.reduce((s, r) => s + r.quantity, 0);
  const remaining = sale ? sale.quantity - used : 0;
  const cents = sale ? Math.round(sale.totalValue * 100) : 0;
  const refund = sale ? (Number(quantity) === remaining
    ? cents - returned.reduce((s, r) => s + Math.round(r.amount * 100), 0)
    : Math.floor(cents * Number(quantity) / sale.quantity)) / 100 : 0;
  const replacementProduct = (products as any[]).find(p => String(p.id) === replacement);
  const replacementTotal = replacementProduct ? Math.round(Number(replacementProduct.price) * 100) * Number(replacementQty) / 100 : 0;
  const matches = useMemo(() => sales.filter(s => !search || `${s.id} ${s.clientName} ${s.productName}`.toLowerCase().includes(search.toLowerCase())).slice().reverse(), [sales, search]);

  async function execute() {
    if (busy) return;
    setBusy(true); setError("");
    const body = { saleId: Number(saleId), quantity: Number(quantity), reason,
      ...(replacement ? { replacementProductId: Number(replacement), replacementQuantity: Number(replacementQty) } : {}) };
    const fingerprint = JSON.stringify(body), requestId = requests.current.get(fingerprint) ?? crypto.randomUUID();
    requests.current.set(fingerprint, requestId);
    try {
      const data = await request("/returns/execute", { ...body, requestId });
      setResult(`Operação #${data.operation.id} registrada. Reposição do estoque e lançamento de caixa concluídos.`);
      await queryClient.invalidateQueries();
    } catch (e) { setError(e instanceof Error ? e.message : "Falha na devolução"); }
    finally { setBusy(false); }
  }
  return <Dialog open={open} onOpenChange={value => { if (!busy) onOpenChange(value); }}>
    <DialogContent className="max-h-[90dvh] overflow-y-auto">
      <DialogHeader><DialogTitle>Devolução e troca no PDV</DialogTitle></DialogHeader>
      <p className="text-sm text-muted-foreground">Localize a venda original. O registro não transfere dinheiro no banco nem estorna a maquininha automaticamente.</p>
      {result ? <><p role="status" className="text-emerald-400">{result}</p><Button onClick={() => onOpenChange(false)}>Concluir</Button></> : <>
        <Input aria-label="Buscar venda" placeholder="Número, cliente ou produto" value={search} onChange={e => setSearch(e.target.value)} />
        {salesQuery.isPending || returnsQuery.isPending ? <p>Carregando vendas...</p> : salesQuery.isError || returnsQuery.isError ? <p role="alert">Falha ao consultar vendas e devoluções. Feche e tente novamente.</p> : <>
          <label>Venda original<select aria-label="Venda original" className="w-full rounded border border-white/15 bg-zinc-900 p-2" value={saleId} onChange={e => { setSaleId(e.target.value); setQuantity("1"); setConfirmed(false); setError(""); }}>
            <option value="">Selecione a venda</option>{matches.map(s => <option key={s.id} value={s.id}>#{s.id} · {s.productName} · {s.clientName} · {formatCurrency(s.totalValue)} · {s.date}</option>)}
          </select></label>
          {sale && <p className="text-sm">Vendidos: {sale.quantity} · Já devolvidos: {used} · Disponíveis: {remaining} · Pagamento original: {sale.paymentMethod}</p>}
          <label>Quantidade devolvida<Input aria-label="Quantidade devolvida" type="number" min="1" max={remaining} value={quantity} onChange={e => { setQuantity(e.target.value); setConfirmed(false); }} /></label>
          <label>Motivo<Input aria-label="Motivo" maxLength={500} value={reason} onChange={e => setReason(e.target.value)} /></label>
          <label>Trocar por (opcional)<select aria-label="Produto de troca" value={replacement} onChange={e => { setReplacement(e.target.value); setConfirmed(false); }} className="w-full rounded border border-white/15 bg-zinc-900 p-2">
            <option value="">Somente devolução</option>{(products as any[]).map(p => <option key={p.id} value={p.id}>{p.name} · {formatCurrency(Number(p.price))} · estoque {p.stock}</option>)}
          </select></label>
          {replacement && <label>Quantidade da troca<Input type="number" min="1" aria-label="Quantidade da troca" value={replacementQty} onChange={e => { setReplacementQty(e.target.value); setConfirmed(false); }} /></label>}
          {sale && <p>Devolução: {formatCurrency(refund)}{replacement && <> · Novo produto: {formatCurrency(replacementTotal)} · Diferença: {formatCurrency(replacementTotal - refund)}</>}</p>}
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />Confirmei a entrada física da peça, a forma de reembolso original e, na troca, o recebimento/devolução da diferença. Esta ação movimenta caixa e estoque.</label>
          {error && <p role="alert" className="text-red-400">{error}</p>}
          <Button disabled={busy || !sale || !reason.trim() || !confirmed || !Number.isInteger(Number(quantity)) || Number(quantity) < 1 || Number(quantity) > remaining || (!!replacement && (!Number.isInteger(Number(replacementQty)) || Number(replacementQty) < 1))} onClick={execute}>{busy ? "Registrando..." : "Confirmar operação"}</Button>
        </>}
      </>}
    </DialogContent>
  </Dialog>;
}
