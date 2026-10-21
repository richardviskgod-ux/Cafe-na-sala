import { customFetch } from "@workspace/api-client-react";
import { useState, useMemo } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useQuery } from "@tanstack/react-query";
import { useListSales } from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";
import { useConfigGuard } from "@/hooks/useConfigGuard";
import { FileText, Printer, Download, Search, Eye } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include" }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface SettingsData {
  companyName?: string; cnpj?: string; phone?: string;
  address?: string; email?: string;
}

function printReceipt(sale: any, settings: SettingsData) {
  const company = settings?.companyName || "Minha Empresa";
  const cnpj = settings?.cnpj || "";
  const address = settings?.address || "";
  const phone = settings?.phone || "";
  const date = new Date(sale.rawDate || sale.date).toLocaleString("pt-BR");
  const w = window.open("", "_blank", "width=400,height=600");
  if (!w) return;
  w.document.write(`<!DOCTYPE html>
<html><head><meta charset="utf-8"/><title>Cupom Fiscal</title>
<style>
*{margin:0;padding:0;box-sizing:border-box;}
body{font-family:'Courier New',monospace;font-size:12px;padding:20px;max-width:350px;margin:0 auto;}
.center{text-align:center;} .bold{font-weight:700;}
.line{border-top:1px dashed #000;margin:8px 0;}
.double{border-top:2px dashed #000;margin:8px 0;}
.row{display:flex;justify-content:space-between;}
.title{font-size:14px;font-weight:800;margin-bottom:4px;}
</style>
</head><body>
<div class="center">
  <div class="title">${company}</div>
  ${cnpj ? `<p>CNPJ: ${cnpj}</p>` : ""}
  ${address ? `<p>${address}</p>` : ""}
  ${phone ? `<p>Tel: ${phone}</p>` : ""}
</div>
<div class="line"></div>
<div class="center bold">CUPOM NÃO FISCAL</div>
<div class="line"></div>
<div class="row"><span>N° Venda:</span><span>${sale.id}</span></div>
<div class="row"><span>Data:</span><span>${date}</span></div>
<div class="row"><span>Cliente:</span><span>${sale.clientName || "Consumidor Final"}</span></div>
${sale.sellerName ? `<div class="row"><span>Vendedor:</span><span>${sale.sellerName}</span></div>` : ""}
<div class="line"></div>
<div class="bold">ITENS</div>
<div class="line"></div>
<div class="row">
  <span style="flex:1">${sale.productName}</span>
  <span>${sale.quantity}x</span>
  <span style="margin-left:8px">${formatCurrency(sale.unitPrice)}</span>
</div>
<div class="double"></div>
<div class="row bold"><span>TOTAL</span><span>${formatCurrency(sale.totalValue)}</span></div>
<div class="line"></div>
<div class="row"><span>Forma Pagto:</span><span>${sale.paymentMethod || "–"}</span></div>
<div class="line"></div>
<div class="center" style="font-size:11px;color:#666;">Obrigado pela preferência!</div>
<script>window.print(); window.close();</script>
</body></html>`);
  w.document.close();
}

function printInvoice(sales: any[], client: string, settings: SettingsData) {
  const company = settings?.companyName || "Minha Empresa";
  const total = sales.reduce((a, s) => a + s.totalValue, 0);
  const w = window.open("", "_blank", "width=800,height=900");
  if (!w) return;
  const rows = sales.map(s => `<tr>
    <td style="padding:8px 12px;">${new Date(s.rawDate || s.date).toLocaleDateString("pt-BR")}</td>
    <td style="padding:8px 12px;">${s.productName}</td>
    <td style="padding:8px 12px;text-align:center;">${s.quantity}</td>
    <td style="padding:8px 12px;text-align:right;">${formatCurrency(s.unitPrice)}</td>
    <td style="padding:8px 12px;text-align:right;font-weight:700;">${formatCurrency(s.totalValue)}</td>
  </tr>`).join("");
  w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"/><title>Fatura</title>
<style>*{margin:0;padding:0;box-sizing:border-box;}body{font-family:'Segoe UI',sans-serif;padding:40px;color:#111;font-size:13px;}
.header{display:flex;justify-content:space-between;margin-bottom:32px;align-items:flex-start;}
.title{font-size:24px;font-weight:800;color:#4f46e5;}
table{width:100%;border-collapse:collapse;margin-top:16px;}
th{background:#f5f3ff;font-size:11px;text-transform:uppercase;letter-spacing:0.05em;padding:8px 12px;text-align:left;}
tr:nth-child(even)td{background:#f9f9f9;}
.total-row td{font-weight:700;border-top:2px solid #4f46e5;font-size:14px;}
.footer{margin-top:24px;text-align:right;color:#666;font-size:11px;}
</style></head><body>
<div class="header">
  <div><div class="title">${company}</div>${settings?.cnpj ? `<p>CNPJ: ${settings.cnpj}</p>` : ""}${settings?.address ? `<p>${settings.address}</p>` : ""}</div>
  <div style="text-align:right;"><h2 style="color:#4f46e5;">FATURA</h2><p>Cliente: ${client}</p><p>Data: ${new Date().toLocaleDateString("pt-BR")}</p></div>
</div>
<table><thead><tr><th>Data</th><th>Produto</th><th>Qtd</th><th>Unitário</th><th>Total</th></tr></thead>
<tbody>${rows}<tr class="total-row"><td colspan="4">TOTAL</td><td style="text-align:right;">${formatCurrency(total)}</td></tr></tbody></table>
<div class="footer">Documento sem valor fiscal — ${company}</div>
<script>window.print(); window.close();</script>
</body></html>`);
  w.document.close();
}

export default function NotaFiscal() {
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [clientFilter, setClientFilter] = useState("all");
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [previewSale, setPreviewSale] = useState<any | null>(null);

  const { data: sales = [] } = useListSales();
  const { data: settings } = useQuery<SettingsData>({
    queryKey: ["settings"], queryFn: () => apiFetch("/api/settings"),
    retry: false,
  });
  const { toast } = useToast();
  const { guard } = useConfigGuard();

  const clients = useMemo(() => {
    const s = new Set<string>();
    (sales as any[]).forEach(x => { if (x.clientName) s.add(x.clientName); });
    return Array.from(s).sort();
  }, [sales]);

  const filtered = useMemo(() => (sales as any[]).filter(s => {
    const matchSearch = !search || s.productName.toLowerCase().includes(search.toLowerCase()) || (s.clientName || "").toLowerCase().includes(search.toLowerCase());
    const matchClient = clientFilter === "all" || s.clientName === clientFilter;
    const sDate = (s.rawDate || s.date || "").substring(0, 10);
    const matchFrom = !dateFrom || sDate >= dateFrom;
    const matchTo = !dateTo || sDate <= dateTo;
    return matchSearch && matchClient && matchFrom && matchTo;
  }).sort((a: any, b: any) => new Date(b.rawDate || b.date).getTime() - new Date(a.rawDate || a.date).getTime()), [sales, search, clientFilter, dateFrom, dateTo]);

  const selectedSales = filtered.filter(s => selected.has(s.id));
  const selectedTotal = selectedSales.reduce((a, s) => a + s.totalValue, 0);

  const toggleSelect = (id: number) => setSelected(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const toggleAll = () => {
    if (selected.size === filtered.length) setSelected(new Set());
    else setSelected(new Set(filtered.map(s => s.id)));
  };

  const printFatura = () => {
    if (!guard(!!settings?.cnpj?.trim(), {
      title: "CNPJ não preenchido",
      description: "Preencha o CNPJ da sua empresa para emitir documentos fiscais.",
      navigateTo: "/configuracoes-loja",
      actionLabel: "Preencher agora →",
    })) return;
    const client = selectedSales.length === 1 ? selectedSales[0].clientName || "Consumidor Final"
      : clientFilter !== "all" ? clientFilter : "Vários Clientes";
    printInvoice(selectedSales, client, settings || {});
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <FileText className="w-8 h-8 text-blue-400" /> Notas & Recibos
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Imprima cupons individuais ou faturas agrupadas por cliente</p>
          </div>
          {selected.size > 0 && (
            <div className="flex gap-2 items-center">
              <p className="text-sm text-white">{selected.size} selecionado(s) · {formatCurrency(selectedTotal)}</p>
              <Button className="bg-blue-600 hover:bg-blue-700" onClick={printFatura}>
                <Printer className="w-4 h-4 mr-2" /> Imprimir Fatura
              </Button>
            </div>
          )}
        </div>

        {/* Filters */}
        <div className="flex gap-3 flex-wrap">
          <div className="relative flex-1 max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Buscar produto ou cliente..." className="bg-black/30 border-white/10 text-white pl-9" />
          </div>
          <select value={clientFilter} onChange={e => setClientFilter(e.target.value)}
            className="bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
            <option value="all">Todos os clientes</option>
            {clients.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <Input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)}
            className="bg-black/30 border-white/10 text-white w-36" />
          <Input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)}
            className="bg-black/30 border-white/10 text-white w-36" />
          {(search || clientFilter !== "all" || dateFrom || dateTo) && (
            <Button variant="outline" className="border-white/10 text-muted-foreground" onClick={() => { setSearch(""); setClientFilter("all"); setDateFrom(""); setDateTo(""); setSelected(new Set()); }}>
              Limpar
            </Button>
          )}
        </div>

        {/* Summary */}
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: "Vendas filtradas", value: filtered.length, color: "text-blue-400" },
            { label: "Total filtrado", value: formatCurrency(filtered.reduce((a, s) => a + s.totalValue, 0)), color: "text-emerald-400" },
            { label: "Selecionados", value: selected.size, color: "text-violet-400" },
          ].map(s => (
            <Card key={s.label} className="bg-black/20 border-white/5">
              <CardContent className="p-3">
                <p className="text-xs text-muted-foreground">{s.label}</p>
                <p className={cn("text-xl font-bold", s.color)}>{s.value}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Sales table */}
        <Card className="bg-black/20 border-white/5">
          <CardContent className="p-4">
            <div className="overflow-x-auto max-h-[60vh]">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-zinc-900/90 backdrop-blur">
                  <tr className="border-b border-white/10">
                    <th className="py-2 px-3 text-left">
                      <input type="checkbox" checked={selected.size === filtered.length && filtered.length > 0}
                        onChange={toggleAll} className="w-4 h-4 rounded cursor-pointer" />
                    </th>
                    {["N°", "Data", "Cliente", "Produto", "Qtd", "Unit.", "Total", "Pagto", "Ações"].map(h => (
                      <th key={h} className="text-left py-2 px-3 text-xs text-muted-foreground font-medium">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 && (
                    <tr><td colSpan={9} className="py-8 text-center text-muted-foreground">Nenhuma venda encontrada.</td></tr>
                  )}
                  {filtered.map(s => (
                    <tr key={s.id} className={cn("border-b border-white/5 hover:bg-white/3 transition-colors", selected.has(s.id) ? "bg-blue-500/5" : "")}>
                      <td className="py-2 px-3">
                        <input type="checkbox" checked={selected.has(s.id)} onChange={() => toggleSelect(s.id)} className="w-4 h-4 rounded cursor-pointer" />
                      </td>
                      <td className="py-2 px-3 text-muted-foreground text-xs">#{s.id}</td>
                      <td className="py-2 px-3 text-muted-foreground text-xs">{new Date(s.rawDate || s.date).toLocaleDateString("pt-BR")}</td>
                      <td className="py-2 px-3 text-white text-xs max-w-[120px] truncate">{s.clientName || "–"}</td>
                      <td className="py-2 px-3 text-white text-xs max-w-[100px] truncate">{s.productName}</td>
                      <td className="py-2 px-3 text-muted-foreground text-xs">{s.quantity}</td>
                      <td className="py-2 px-3 text-muted-foreground text-xs">{formatCurrency(s.unitPrice)}</td>
                      <td className="py-2 px-3 text-emerald-400 font-bold text-xs">{formatCurrency(s.totalValue)}</td>
                      <td className="py-2 px-3 text-muted-foreground text-xs">{s.paymentMethod || "–"}</td>
                      <td className="py-2 px-3">
                        <div className="flex gap-1">
                          <Button size="icon" variant="ghost" className="h-6 w-6 text-muted-foreground hover:text-blue-400"
                            onClick={() => setPreviewSale(s)}>
                            <Eye className="w-3 h-3" />
                          </Button>
                          <Button size="icon" variant="ghost" className="h-6 w-6 text-muted-foreground hover:text-emerald-400"
                            onClick={() => printReceipt(s, settings || {})}>
                            <Printer className="w-3 h-3" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Preview modal */}
      {previewSale && (
        <Dialog open={!!previewSale} onOpenChange={() => setPreviewSale(null)}>
          <DialogContent className="bg-zinc-900 border-white/10 max-w-sm">
            <DialogHeader>
              <DialogTitle className="text-white flex items-center gap-2">
                <FileText className="w-5 h-5 text-blue-400" /> Cupom Fiscal — Venda #{previewSale.id}
              </DialogTitle>
            </DialogHeader>
            <div className="font-mono text-xs bg-black/40 rounded-xl p-4 space-y-1 border border-white/5">
              <p className="text-center text-white font-bold text-sm">{(settings as any)?.companyName || "Minha Empresa"}</p>
              {(settings as any)?.cnpj && <p className="text-center text-muted-foreground">CNPJ: {(settings as any).cnpj}</p>}
              <div className="border-t border-dashed border-white/20 my-2" />
              <p className="text-center text-white font-bold">CUPOM NÃO FISCAL</p>
              <div className="border-t border-dashed border-white/20 my-2" />
              <div className="flex justify-between"><span className="text-muted-foreground">N° Venda:</span><span className="text-white">{previewSale.id}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Data:</span><span className="text-white">{new Date(previewSale.rawDate || previewSale.date).toLocaleDateString("pt-BR")}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Cliente:</span><span className="text-white">{previewSale.clientName || "Consumidor Final"}</span></div>
              <div className="border-t border-dashed border-white/20 my-2" />
              <p className="text-white font-bold">ITENS</p>
              <div className="border-t border-dashed border-white/20 my-2" />
              <div className="flex justify-between">
                <span className="text-white flex-1">{previewSale.productName}</span>
                <span className="text-muted-foreground">{previewSale.quantity}x {formatCurrency(previewSale.unitPrice)}</span>
              </div>
              <div className="border-t border-double border-white/30 my-2" />
              <div className="flex justify-between font-bold"><span className="text-white">TOTAL</span><span className="text-emerald-400">{formatCurrency(previewSale.totalValue)}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Forma Pagto:</span><span className="text-white">{previewSale.paymentMethod || "–"}</span></div>
              <div className="border-t border-dashed border-white/20 my-2" />
              <p className="text-center text-muted-foreground">Obrigado pela preferência!</p>
            </div>
            <Button className="w-full bg-blue-600 hover:bg-blue-700" onClick={() => printReceipt(previewSale, settings || {})}>
              <Printer className="w-4 h-4 mr-2" /> Imprimir Cupom
            </Button>
          </DialogContent>
        </Dialog>
      )}
    </DashboardLayout>
  );
}
