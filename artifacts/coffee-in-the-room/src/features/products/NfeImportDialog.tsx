import { useState, useRef } from "react";
import { FileCode2, Upload, CheckCircle2, AlertTriangle, PackagePlus, Link2, Receipt, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency } from "@/lib/utils";
import { useQueryClient } from "@tanstack/react-query";
import { getListProductsQueryKey, useListProducts } from "@workspace/api-client-react";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

interface PreviewItem {
  index: number;
  supplierCode: string;
  ean: string;
  name: string;
  unit: string;
  quantity: number;
  unitCost: number;
  totalCost: number;
  matchedProductId: number | null;
  matchedProductName: string | null;
  matchedCurrentStock: number | null;
  matchedCurrentCost: number | null;
  matchedCurrentPrice: number | null;
  suggestedSalePrice: number;
}

interface NfePreviewData {
  accessKey: string;
  invoiceNumber: string;
  series: string;
  issuedAt: string;
  alreadyImported: boolean;
  importedAt: string | null;
  supplier: {
    cnpj: string;
    name: string;
    tradeName: string;
    phone: string;
    address: string;
  };
  matchedSupplier: { id: number; name: string; cnpj: string | null } | null;
  totals: {
    productsValue: number;
    freightValue: number;
    discountValue: number;
    invoiceTotal: number;
  };
  items: PreviewItem[];
  bills: Array<{ number: string; dueDate: string; amount: number }>;
}

interface ItemDecision {
  action: "match" | "create" | "ignore";
  productId: number | null;
  salePrice: string;
}

interface NfeImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported?: () => void;
}

export function NfeImportDialog({ open, onOpenChange, onImported }: NfeImportDialogProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: products = [] } = useListProducts();
  const fileRef = useRef<HTMLInputElement>(null);

  const [xmlText, setXmlText] = useState("");
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [importing, setImporting] = useState(false);
  const [preview, setPreview] = useState<NfePreviewData | null>(null);
  const [decisions, setDecisions] = useState<Record<number, ItemDecision>>({});
  const [createBills, setCreateBills] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  function resetAll() {
    setXmlText("");
    setPreview(null);
    setDecisions({});
    setErrorMsg("");
    setCreateBills(true);
  }

  async function runPreview(rawXml: string) {
    setErrorMsg("");
    setLoadingPreview(true);
    try {
      const res = await fetch(`${BASE}/api/nfe/preview`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ xml: rawXml }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Não foi possível ler o XML da NF-e.");
        setPreview(null);
        return;
      }
      setPreview(data);
      const initial: Record<number, ItemDecision> = {};
      for (const item of data.items as PreviewItem[]) {
        initial[item.index] = item.matchedProductId
          ? {
              action: "match",
              productId: item.matchedProductId,
              salePrice: String(item.matchedCurrentPrice ?? item.suggestedSalePrice),
            }
          : {
              action: "create",
              productId: null,
              salePrice: String(item.suggestedSalePrice),
            };
      }
      setDecisions(initial);
    } catch {
      setErrorMsg("Erro de comunicação ao processar XML.");
    } finally {
      setLoadingPreview(false);
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || "");
      setXmlText(content);
      runPreview(content);
    };
    reader.readAsText(file);
    e.target.value = "";
  }

  async function handleConfirmImport() {
    if (!preview) return;
    setImporting(true);
    setErrorMsg("");
    try {
      const itemsPayload = preview.items.map((item) => {
        const dec = decisions[item.index] ?? { action: "ignore", productId: null, salePrice: String(item.suggestedSalePrice) };
        return {
          action: dec.action,
          productId: dec.action === "match" ? dec.productId : null,
          name: item.name,
          sku: item.ean || item.supplierCode || undefined,
          quantity: item.quantity,
          unitCost: item.unitCost,
          salePrice: parseFloat(dec.salePrice || "0") || item.suggestedSalePrice,
        };
      });

      const res = await fetch(`${BASE}/api/nfe/import`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          accessKey: preview.accessKey,
          invoiceNumber: preview.invoiceNumber,
          series: preview.series,
          issuedAt: preview.issuedAt,
          supplier: preview.supplier,
          totalValue: preview.totals.invoiceTotal,
          items: itemsPayload,
          createBills,
          bills: preview.bills,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Erro ao importar NF-e.");
        return;
      }

      await queryClient.refetchQueries({ queryKey: getListProductsQueryKey() });
      queryClient.invalidateQueries({ queryKey: ["suppliers"] });
      queryClient.invalidateQueries({ queryKey: ["bills"] });
      toast({
        title: `NF-e #${preview.invoiceNumber} importada!`,
        description: `${data.updatedProducts} produto(s) atualizado(s), ${data.createdProducts} criado(s)${data.billsCreated ? ` e ${data.billsCreated} conta(s) a pagar lançada(s)` : ""}.`,
      });
      onImported?.();
      resetAll();
      onOpenChange(false);
    } catch {
      setErrorMsg("Erro de rede ao importar NF-e.");
    } finally {
      setImporting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) resetAll(); onOpenChange(v); }}>
      <DialogContent className="bg-[#0f0f14] border-white/10 text-white max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <FileCode2 className="w-5 h-5 text-violet-400" />
            Entrada de Mercadorias via XML (NF-e)
          </DialogTitle>
        </DialogHeader>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {!preview ? (
          <div className="space-y-4">
            <p className="text-xs text-muted-foreground leading-relaxed">
              Selecione o arquivo XML da NF-e do fornecedor para dar entrada automática no estoque, atualizar o preço de custo e lançar as parcelas no Contas a Pagar.
            </p>

            <input
              ref={fileRef}
              type="file"
              accept=".xml,text/xml,application/xml"
              className="hidden"
              onChange={handleFileChange}
            />

            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="w-full py-10 px-6 rounded-2xl border-2 border-dashed border-violet-500/35 bg-violet-500/5 hover:bg-violet-500/10 transition-colors flex flex-col items-center gap-2 text-center"
            >
              {loadingPreview ? (
                <Loader2 className="w-8 h-8 text-violet-400 animate-spin" />
              ) : (
                <Upload className="w-8 h-8 text-violet-400" />
              )}
              <p className="text-sm font-semibold text-white">
                {loadingPreview ? "Lendo NF-e..." : "Clique para selecionar o arquivo XML da NF-e"}
              </p>
              <p className="text-xs text-muted-foreground">Aceita arquivos .xml padrão SEFAZ (versão 3.10 ou 4.00)</p>
            </button>

            <div className="space-y-2">
              <label className="text-xs text-muted-foreground block">Ou cole o conteúdo XML abaixo:</label>
              <textarea
                rows={4}
                value={xmlText}
                onChange={(e) => setXmlText(e.target.value)}
                placeholder="<nfeProc>...</nfeProc>"
                className="w-full rounded-xl bg-black/40 border border-white/10 p-3 text-xs font-mono text-white/80 focus:outline-none focus:border-violet-500/50"
              />
              <div className="flex justify-end">
                <Button
                  type="button"
                  disabled={!xmlText.trim() || loadingPreview}
                  onClick={() => runPreview(xmlText)}
                  className="bg-violet-600 hover:bg-violet-500"
                >
                  Ler XML
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {preview.alreadyImported && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Esta chave NF-e já foi importada anteriormente nesta conta. Para evitar duplicidade no estoque e no financeiro, a reimportação fica bloqueada.</span>
              </div>
            )}

            {/* Header summary */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <p className="text-[11px] text-muted-foreground">Fornecedor</p>
                <p className="text-sm font-bold text-white truncate">{preview.supplier.tradeName || preview.supplier.name}</p>
                <p className="text-xs text-muted-foreground font-mono mt-0.5">CNPJ: {preview.supplier.cnpj || "Não informado"}</p>
                <p className="text-[11px] mt-1 text-emerald-400">
                  {preview.matchedSupplier ? "Fornecedor já cadastrado" : "Será cadastrado automaticamente"}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <p className="text-[11px] text-muted-foreground">Nota Fiscal</p>
                <p className="text-sm font-bold text-white">NF-e #{preview.invoiceNumber} · Série {preview.series}</p>
                <p className="text-xs text-muted-foreground mt-0.5">Emissão: {preview.issuedAt}</p>
                <p className="text-[10px] text-muted-foreground font-mono truncate mt-1">{preview.accessKey}</p>
              </div>
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <p className="text-[11px] text-muted-foreground">Total da Nota</p>
                <p className="text-xl font-display font-bold text-emerald-400">{formatCurrency(preview.totals.invoiceTotal)}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{preview.items.length} item(s) · {preview.bills.length || 1} parcela(s)</p>
              </div>
            </div>

            {/* Items mapping */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-white/80">Itens da nota ({preview.items.length})</p>
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {preview.items.map((item) => {
                  const dec = decisions[item.index] ?? { action: "create", productId: null, salePrice: String(item.suggestedSalePrice) };
                  return (
                    <div key={item.index} className="p-3 rounded-xl bg-black/30 border border-white/10 space-y-2">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-white">{item.name}</p>
                          <p className="text-xs text-muted-foreground">
                            Qtd: <strong className="text-white">{item.quantity} {item.unit}</strong> · Custo un.: <strong className="text-amber-300">{formatCurrency(item.unitCost)}</strong> · Subtotal: {formatCurrency(item.totalCost)}
                            {item.ean ? ` · EAN: ${item.ean}` : item.supplierCode ? ` · Cód: ${item.supplierCode}` : ""}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <select
                            value={dec.action}
                            onChange={(e) => {
                              const nextAction = e.target.value as "match" | "create" | "ignore";
                              setDecisions((prev) => ({
                                ...prev,
                                [item.index]: {
                                  ...dec,
                                  action: nextAction,
                                  productId: nextAction === "match" ? (dec.productId ?? (products as any[])[0]?.id ?? null) : null,
                                },
                              }));
                            }}
                            className="bg-black/50 border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white"
                          >
                            <option value="match">Vincular a produto existente</option>
                            <option value="create">Cadastrar novo produto</option>
                            <option value="ignore">Ignorar item</option>
                          </select>
                        </div>
                      </div>

                      {dec.action === "match" && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                          <div className="flex items-center gap-2">
                            <Link2 className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                            <select
                              value={dec.productId ?? ""}
                              onChange={(e) => {
                                const pid = Number(e.target.value) || null;
                                const found = (products as any[]).find((p) => p.id === pid);
                                setDecisions((prev) => ({
                                  ...prev,
                                  [item.index]: {
                                    ...dec,
                                    productId: pid,
                                    salePrice: found ? String(found.price) : dec.salePrice,
                                  },
                                }));
                              }}
                              className="w-full bg-black/50 border border-white/15 rounded-lg px-2 py-1.5 text-xs text-white"
                            >
                              <option value="">Selecione o produto...</option>
                              {(products as any[]).map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name} (Est: {p.stock} · {formatCurrency(parseFloat(p.price))})
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] text-muted-foreground shrink-0">Preço venda (R$):</span>
                            <Input
                              type="number"
                              step="0.01"
                              value={dec.salePrice}
                              onChange={(e) => setDecisions((prev) => ({ ...prev, [item.index]: { ...dec, salePrice: e.target.value } }))}
                              className="h-8 text-xs bg-black/40 border-white/15"
                            />
                          </div>
                        </div>
                      )}

                      {dec.action === "create" && (
                        <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
                          <span className="flex items-center gap-1 text-emerald-400">
                            <PackagePlus className="w-3.5 h-3.5" /> Novo produto será criado com custo {formatCurrency(item.unitCost)}
                          </span>
                          <div className="flex items-center gap-2 ml-auto">
                            <span className="text-[11px] text-muted-foreground">Preço venda (R$):</span>
                            <Input
                              type="number"
                              step="0.01"
                              value={dec.salePrice}
                              onChange={(e) => setDecisions((prev) => ({ ...prev, [item.index]: { ...dec, salePrice: e.target.value } }))}
                              className="h-8 w-28 text-xs bg-black/40 border-white/15"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Financial bills option */}
            <div className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-2">
              <label className="flex items-center gap-2 text-xs font-semibold text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={createBills}
                  onChange={(e) => setCreateBills(e.target.checked)}
                  className="rounded border-white/20"
                />
                <Receipt className="w-4 h-4 text-violet-400" />
                Lançar automaticamente no Contas a Pagar
              </label>
              {createBills && (
                <div className="flex flex-wrap gap-2 pl-6">
                  {preview.bills.length > 0 ? preview.bills.map((b, i) => (
                    <span key={i} className="text-[11px] px-2.5 py-1 rounded-lg bg-black/40 border border-white/10 text-muted-foreground">
                      Parc. {b.number}: <strong className="text-white">{formatCurrency(b.amount)}</strong> · venc. {b.dueDate}
                    </span>
                  )) : (
                    <span className="text-[11px] px-2.5 py-1 rounded-lg bg-black/40 border border-white/10 text-muted-foreground">
                      Parcela única: <strong className="text-white">{formatCurrency(preview.totals.invoiceTotal)}</strong> · venc. {preview.issuedAt}
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              <Button variant="outline" className="border-white/15" onClick={resetAll}>
                Trocar XML
              </Button>
              <Button
                className="bg-violet-600 hover:bg-violet-500 font-bold"
                disabled={preview.alreadyImported || importing}
                onClick={handleConfirmImport}
              >
                {importing ? (
                  <><Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> Importando...</>
                ) : (
                  <><CheckCircle2 className="w-4 h-4 mr-1.5" /> Confirmar Entrada da NF-e</>
                )}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
