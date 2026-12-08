import { customFetch } from "@workspace/api-client-react";
import { useState, useMemo, useRef, useEffect } from "react";
import { useLocation, useSearch } from "wouter";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ModalPortal } from "@/components/ui/modal-portal";
import { useToast } from "@/hooks/use-toast";
import { useConfigGuard } from "@/hooks/useConfigGuard";
import { useListProducts } from "@workspace/api-client-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ShoppingCart, Plus, Minus, Trash2, Search, Banknote, CreditCard,
  Smartphone, Printer, X, Check, QrCode, AlertCircle, Loader2, Zap, Tag, ChevronDown, Share2,
  ScanBarcode, Scale, Volume2, VolumeX, Keyboard, Wrench,
} from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { cn } from "@/lib/utils";
import QRCodeLib from "qrcode";
import {
  parseScaleBarcode,
  type ScaleBarcodeConfig,
  type ScaleBarcodeMode,
  type ScaleCodeDigits,
} from "@/lib/scale-barcode";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include" }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}
async function apiPost(path: string, body: unknown) {
  const r = await customFetch(`${BASE}${path}`, { ...({
    method: "POST", credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

function crc16(str: string): number {
  let crc = 0xFFFF;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if (crc & 0x8000) crc = (crc << 1) ^ 0x1021;
      else crc = crc << 1;
    }
    crc &= 0xFFFF;
  }
  return crc;
}

function buildPixPayload(pixKey: string, amount: number, merchantName: string): string {
  function emv(id: string, value: string) {
    return `${id}${value.length.toString().padStart(2, "0")}${value}`;
  }
  const name = merchantName.replace(/[^A-Za-z0-9 ]/g, "").slice(0, 25) || "LOJA";
  const merchantAccountInfo = emv("26", emv("00", "br.gov.bcb.pix") + emv("01", pixKey));
  const partial =
    emv("00", "01") +           // formato obrigatório
    emv("01", "12") +           // reutilizável (12) — 11 seria uso único
    merchantAccountInfo +
    emv("52", "0000") +
    emv("53", "986") +          // BRL
    emv("54", amount.toFixed(2)) +
    emv("58", "BR") +
    emv("59", name) +
    emv("60", "Brasil") +
    emv("62", emv("05", "***")) +
    "6304";
  return partial + crc16(partial).toString(16).toUpperCase().padStart(4, "0");
}

interface CartItem {
  lineKey: string;
  productId: number;
  name: string;
  price: number;
  quantity: number;
  stock?: number;
  customTotal?: number;
  scaleBarcode?: string;
  scaleWeightKg?: number;
  scaleBadge?: string;
}

const FAST_MODE_KEY = "yuki-pdv-fast-mode";
const SCALE_CONFIG_KEY = "yuki-pdv-scale-config";
const BEEP_KEY = "yuki-pdv-beep";

function loadScaleConfig(): ScaleBarcodeConfig {
  try {
    const raw = localStorage.getItem(SCALE_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        codeDigits: parsed.codeDigits === 4 ? 4 : 5,
        mode: parsed.mode === "weight" ? "weight" : "price",
      };
    }
  } catch {}
  return { codeDigits: 5, mode: "price" };
}

function playScanBeep(ok: boolean) {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = ok ? "sine" : "sawtooth";
    osc.frequency.setValueAtTime(ok ? 1180 : 320, ctx.currentTime);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (ok ? 0.08 : 0.16));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (ok ? 0.09 : 0.17));
  } catch {}
}

const PAYMENT_METHODS = [
  { key: "dinheiro",  label: "Dinheiro",  icon: Banknote },
  { key: "credito",   label: "Crédito",   icon: CreditCard },
  { key: "debito",    label: "Débito",    icon: CreditCard },
  { key: "pix",       label: "PIX",       icon: Smartphone },
];

const PROVIDER_LABELS: Record<string, string> = {
  manual: "Maquininha",
  mercadopago: "Mercado Pago Point",
  stone: "Stone",
  cielo: "Cielo LIO",
  pagbank: "PagBank",
};

type PixStatus = "idle" | "loading" | "aguardando" | "verificando" | "aprovado" | "cancelado";
type CardStatus = "idle" | "loading" | "aguardando" | "verificando" | "aprovado" | "recusado";

interface PixModalState {
  open: boolean; txid: string; qrDataUrl: string; useEfi: boolean;
  status: PixStatus; errorMsg: string;
}
interface CardModalState {
  open: boolean; intentId: string; type: "credito" | "debito";
  status: CardStatus; useMP: boolean; errorMsg: string;
}

const INITIAL_PIX: PixModalState = { open: false, txid: "", qrDataUrl: "", useEfi: false, status: "idle", errorMsg: "" };
const INITIAL_CARD: CardModalState = { open: false, intentId: "", type: "credito", status: "idle", useMP: false, errorMsg: "" };

import { PDVReturnDialog } from "@/features/products/PDVReturnDialog";

export default function PDV() {
  const [returnOpen, setReturnOpen] = useState(false);
  const [fastMode, setFastMode] = useState<boolean>(() => localStorage.getItem(FAST_MODE_KEY) === "1");
  const [scaleConfig, setScaleConfig] = useState<ScaleBarcodeConfig>(loadScaleConfig);
  const [scaleSettingsOpen, setScaleSettingsOpen] = useState(false);
  const [beepEnabled, setBeepEnabled] = useState<boolean>(() => localStorage.getItem(BEEP_KEY) !== "0");
  const [lastScanned, setLastScanned] = useState<{ name: string; qty: number; lineTotal: number; badge?: string } | null>(null);
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [payMethod, setPayMethod] = useState("dinheiro");
  const [cashReceived, setCashReceived] = useState("");
  const [clientId, setClientId] = useState<number | null>(null);
  const [clientName, setClientName] = useState("");
  const [success, setSuccess] = useState(false);
  const [discount, setDiscount] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; description?: string; type: string; value: number } | null>(null);
  const [couponPickerOpen, setCouponPickerOpen] = useState(false);
  const [couponLoading, setCouponLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [pixModal, setPixModal] = useState<PixModalState>(INITIAL_PIX);
  const [cardModal, setCardModal] = useState<CardModalState>(INITIAL_CARD);
  const [notApproved, setNotApproved] = useState(false);
  const [mobileTab, setMobileTab] = useState<"produtos" | "carrinho">("produtos");
  const [receiptOpen, setReceiptOpen] = useState(false);
  const pixPollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cardPollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const clientSelectRef = useRef<HTMLSelectElement>(null);
  const saleRequests = useRef(new Map<string, string>());
  const savingSale = useRef(false);
  const { toast } = useToast();
  const { guard } = useConfigGuard();
  const queryClient = useQueryClient();

  const [, setLocation] = useLocation();
  const searchParams = new URLSearchParams(useSearch());
  const orderIdParam = searchParams.get("orderId");
  const parsedOrderId = orderIdParam ? Number(orderIdParam) : null;
  const activeOrderId = parsedOrderId && Number.isSafeInteger(parsedOrderId) && parsedOrderId > 0 ? parsedOrderId : null;

  const { data: activeOrder } = useQuery<any>({
    queryKey: ["pdv-order", activeOrderId],
    queryFn: () => apiFetch(`/api/orders/${activeOrderId}`),
    enabled: Boolean(activeOrderId),
    retry: false,
  });

  useEffect(() => {
    if (activeOrder) {
      if (activeOrder.clientId) setClientId(activeOrder.clientId);
      if (activeOrder.clientName) setClientName(activeOrder.clientName);
      setMobileTab("carrinho");
    }
  }, [activeOrder]);

  const { data: products = [] } = useListProducts();
  const { data: clients = [] } = useQuery<any[]>({ queryKey: ["clients"], queryFn: () => apiFetch("/api/clients") });
  const { data: settings } = useQuery<any>({ queryKey: ["settings"], queryFn: () => apiFetch("/api/settings"), retry: false });
  const { data: allCoupons = [] } = useQuery<any[]>({ queryKey: ["coupons"], queryFn: () => apiFetch("/api/coupons"), retry: false });
  const activeCoupons = (allCoupons as any[]).filter(c => c.active);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (products as any[]).filter(p =>
      !q ||
      p.name.toLowerCase().includes(q) ||
      (p.sku || "").toLowerCase().includes(q) ||
      (p.code || "").toLowerCase().includes(q) ||
      (p.serialNumber || "").toLowerCase().includes(q)
    ).slice(0, fastMode ? 12 : 30);
  }, [products, search, fastMode]);

  const subtotal = activeOrder
    ? Number(activeOrder.grandTotal || 0)
    : cart.reduce((a, i) => a + (i.customTotal ?? i.price * i.quantity), 0);
  const discountAmt = parseFloat(discount) || 0;
  const total = Math.max(0, subtotal - discountAmt);
  const change = payMethod === "dinheiro" && cashReceived ? Math.max(0, parseFloat(cashReceived) - total) : 0;

  function toggleFastMode() {
    setFastMode(prev => {
      const next = !prev;
      localStorage.setItem(FAST_MODE_KEY, next ? "1" : "0");
      setTimeout(() => searchRef.current?.focus(), 50);
      return next;
    });
  }

  function updateScaleConfig(patch: Partial<ScaleBarcodeConfig>) {
    setScaleConfig(prev => {
      const next = { ...prev, ...patch };
      localStorage.setItem(SCALE_CONFIG_KEY, JSON.stringify(next));
      return next;
    });
  }

  function toggleBeep() {
    setBeepEnabled(prev => {
      const next = !prev;
      localStorage.setItem(BEEP_KEY, next ? "1" : "0");
      return next;
    });
  }

  function stopAllPolling() {
    if (pixPollRef.current) { clearInterval(pixPollRef.current); pixPollRef.current = null; }
    if (cardPollRef.current) { clearInterval(cardPollRef.current); cardPollRef.current = null; }
  }
  useEffect(() => () => stopAllPolling(), []);

  useEffect(() => {
    if (fastMode) searchRef.current?.focus();
  }, [fastMode]);

  function addToCart(product: any, qty = 1) {
    const unitPrice = parseFloat(product.price);
    const lineKey = `p:${product.id}`;
    setCart(prev => {
      const existing = prev.find(i => i.lineKey === lineKey);
      if (existing) return prev.map(i => i.lineKey === lineKey ? { ...i, quantity: i.quantity + qty } : i);
      return [...prev, { lineKey, productId: product.id, name: product.name, price: unitPrice, quantity: qty, stock: product.stock }];
    });
    setLastScanned({ name: product.name, qty, lineTotal: unitPrice * qty });
    if (beepEnabled && fastMode) playScanBeep(true);
    setSearch("");
    searchRef.current?.focus();
  }

  function addScaleItemToCart(product: any, scaleBarcode: string, totalValue: number, weightKg?: number) {
    const roundedTotal = Math.round(totalValue * 100) / 100;
    if (roundedTotal <= 0) {
      toast({ title: "Valor da etiqueta de balança inválido", variant: "destructive" });
      if (beepEnabled) playScanBeep(false);
      return;
    }
    const badge = weightKg
      ? `${weightKg.toFixed(3).replace(".", ",")} kg • Balança`
      : "Etiqueta de balança";
    const lineKey = `scale:${product.id}:${scaleBarcode}:${Date.now()}`;
    setCart(prev => [
      ...prev,
      {
        lineKey,
        productId: product.id,
        name: product.name,
        price: roundedTotal,
        quantity: 1,
        stock: product.stock,
        customTotal: roundedTotal,
        scaleBarcode,
        scaleWeightKg: weightKg,
        scaleBadge: badge,
      },
    ]);
    setLastScanned({ name: product.name, qty: 1, lineTotal: roundedTotal, badge });
    if (beepEnabled) playScanBeep(true);
    setSearch("");
    searchRef.current?.focus();
  }

  function handleBarcodeSubmit(rawInput?: string) {
    const input = (rawInput ?? search).trim();
    if (!input) return;

    // 1) Multiplicador de caixa rápido: "3*789..." ou "3x101"
    let qty = 1;
    let code = input;
    const multMatch = input.match(/^(\d{1,3})\s*[*xX]\s*(.+)$/);
    if (multMatch) {
      qty = Math.max(1, parseInt(multMatch[1], 10));
      code = multMatch[2].trim();
    }

    // 2) Etiqueta de balança EAN-13 (inicia com 2, 13 dígitos)
    if (/^2\d{12}$/.test(code)) {
      const parsed = parseScaleBarcode(code, scaleConfig);
      if (!parsed) {
        if (beepEnabled) playScanBeep(false);
        toast({ title: "Etiqueta de balança inválida", description: "Dígito verificador EAN-13 não confere.", variant: "destructive" });
        setSearch("");
        return;
      }
      const match = (products as any[]).find(p => {
        const candidates = [p.sku, p.code, String(p.id)].filter(Boolean).map((v: any) => String(v).trim());
        return candidates.some(c => {
          const stripped = c.replace(/^0+/, "") || "0";
          return c === parsed.productCode || stripped === parsed.normalizedCode;
        });
      });
      if (!match) {
        if (beepEnabled) playScanBeep(false);
        toast({
          title: `Produto da balança não encontrado (código ${parsed.productCode})`,
          description: "Cadastre o código da balança no campo SKU do produto.",
          variant: "destructive",
        });
        setSearch("");
        return;
      }
      if (parsed.mode === "weight" && parsed.weightKg) {
        const computedTotal = Math.round(parsed.weightKg * parseFloat(match.price) * 100) / 100;
        addScaleItemToCart(match, parsed.raw, computedTotal, parsed.weightKg);
      } else if (parsed.valueInReais) {
        addScaleItemToCart(match, parsed.raw, parsed.valueInReais);
      }
      return;
    }

    // 3) Correspondência exata por SKU, código, série ou ID
    const lower = code.toLowerCase();
    const exact = (products as any[]).find(p =>
      (p.sku && String(p.sku).trim().toLowerCase() === lower) ||
      (p.code && String(p.code).trim().toLowerCase() === lower) ||
      (p.serialNumber && String(p.serialNumber).trim().toLowerCase() === lower) ||
      String(p.id) === code
    );
    if (exact) {
      addToCart(exact, qty);
      return;
    }

    // 4) Se houver exatamente 1 produto filtrado, adiciona direto
    if (filteredProducts.length === 1) {
      addToCart(filteredProducts[0], qty);
      return;
    }

    if (beepEnabled && fastMode) playScanBeep(false);
    toast({ title: "Produto não encontrado", description: `Nenhum item exato para "${code}".`, variant: "destructive" });
  }

  function updateQty(lineKey: string, delta: number) {
    setCart(prev => prev.map(i => i.lineKey === lineKey ? { ...i, quantity: Math.max(1, i.quantity + delta) } : i).filter(i => i.quantity > 0));
  }
  function removeItem(lineKey: string) { setCart(prev => prev.filter(i => i.lineKey !== lineKey)); }
  function clearCart() { setCart([]); setClientId(null); setClientName(""); setDiscount(""); setCashReceived(""); setAppliedCoupon(null); setCouponPickerOpen(false); setLastScanned(null); }

  async function applyCoupon(coupon: any) {
    if (subtotal <= 0) { toast({ title: "Adicione itens ao carrinho primeiro", variant: "destructive" }); return; }
    setCouponLoading(true);
    try {
      const r = await customFetch(`${BASE}/api/coupons/validate`, { ...({
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: coupon.code, orderValue: subtotal }),
      }), responseType: "response" });
      const data = await r.json();
      if (!r.ok) { toast({ title: data.error || "Cupom inválido", variant: "destructive" }); return; }
      setDiscount(data.discount.toFixed(2));
      setAppliedCoupon({ code: data.code, description: data.description, type: data.type, value: data.value });
      setCouponPickerOpen(false);
      toast({ title: `Cupom ${data.code} aplicado!`, description: `Desconto de ${formatCurrency(data.discount)}` });
    } catch {
      toast({ title: "Erro ao validar cupom", variant: "destructive" });
    } finally {
      setCouponLoading(false);
    }
  }

  function removeCoupon() { setAppliedCoupon(null); setDiscount(""); }

  async function registerSale() {
    if (savingSale.current) return;
    savingSale.current = true;
    let completed = false;
    setIsSaving(true);
    try {
      if (activeOrder) {
        await apiPost(`/api/orders/${activeOrder.id}/checkout`, {
          paymentMethod: payMethod,
          discount: discountAmt,
        });
        completed = true;
        queryClient.invalidateQueries();
        setSuccess(true);
        setPixModal(INITIAL_PIX);
        setCardModal(INITIAL_CARD);
        toast({ title: `OS #${String(activeOrder.id).padStart(4, "0")} cobrada com sucesso!` });
        setTimeout(() => {
          setSuccess(false);
          clearCart();
          savingSale.current = false;
          setLocation("/pdv");
        }, 2000);
        return;
      }

      const body = {
        items: cart.map(item => ({
          productId: item.productId,
          quantity: item.quantity,
          ...(item.customTotal !== undefined ? { customTotal: item.customTotal } : {}),
          ...(item.scaleBarcode ? { scaleBarcode: item.scaleBarcode } : {}),
          ...(item.scaleWeightKg !== undefined ? { scaleWeightKg: item.scaleWeightKg } : {}),
        })),
        clientId: clientId || undefined, clientName: clientName || "Avulso",
        paymentMethod: payMethod, discount: discountAmt, expectedTotal: total,
      };
      const fingerprint = JSON.stringify(body);
      const requestId = saleRequests.current.get(fingerprint) ?? crypto.randomUUID();
      saleRequests.current.set(fingerprint, requestId);
      await apiPost("/api/sales/checkout", { ...body, requestId });
      completed = true;
      queryClient.invalidateQueries();
      setSuccess(true);
      setPixModal(INITIAL_PIX);
      setCardModal(INITIAL_CARD);
      setTimeout(() => {
        setSuccess(false); clearCart();
        saleRequests.current.clear();
        savingSale.current = false;
      }, 2500);
    } catch (e: any) {
      toast({ title: "Erro ao finalizar venda", description: e.message, variant: "destructive" });
    } finally {
      if (!completed) savingSale.current = false;
      setIsSaving(false);
    }
  }

  function startPixPolling(txid: string) {
    if (pixPollRef.current) clearInterval(pixPollRef.current);
    pixPollRef.current = setInterval(async () => {
      try {
        setPixModal(m => ({ ...m, status: "verificando" }));
        const resp = await apiFetch(`/api/pix/status/${txid}`);
        if (resp.status === "CONCLUIDA") {
          clearInterval(pixPollRef.current!); pixPollRef.current = null;
          setPixModal(m => ({ ...m, status: "aprovado" }));
          setTimeout(() => registerSale(), 800);
        } else {
          setPixModal(m => ({ ...m, status: "aguardando" }));
        }
      } catch { setPixModal(m => ({ ...m, status: "aguardando" })); }
    }, 4000);
  }

  function startCardPolling(intentId: string) {
    if (cardPollRef.current) clearInterval(cardPollRef.current);
    cardPollRef.current = setInterval(async () => {
      try {
        setCardModal(m => ({ ...m, status: "verificando" }));
        const resp = await apiFetch(`/api/card/status/${intentId}`);
        if (resp.state === "FINISHED") {
          clearInterval(cardPollRef.current!); cardPollRef.current = null;
          setCardModal(m => ({ ...m, status: "aprovado" }));
          setTimeout(() => registerSale(), 800);
        } else if (resp.state === "CANCELED" || resp.state === "ERROR") {
          clearInterval(cardPollRef.current!); cardPollRef.current = null;
          setCardModal(m => ({ ...m, status: "recusado" }));
        } else {
          setCardModal(m => ({ ...m, status: "aguardando" }));
        }
      } catch { setCardModal(m => ({ ...m, status: "aguardando" })); }
    }, 4000);
  }

  async function finalizeSale() {
    if (cart.length === 0) { toast({ title: "Carrinho vazio!", variant: "destructive" }); return; }
    if (!Number.isFinite(discountAmt) || discountAmt < 0 || discountAmt > subtotal ||
        cart.some(i => i.quantity > (i.stock ?? 0))) {
      toast({ title: "Confira o desconto e o estoque dos itens", variant: "destructive" }); return;
    }
    if (payMethod === "dinheiro" && cashReceived && Number(cashReceived) < total) {
      toast({ title: "Valor recebido insuficiente", variant: "destructive" }); return;
    }
    setNotApproved(false);

    if (payMethod === "pix") {
      const hasEfi = settings?.efiClientId && settings?.efiCertificateLoaded;
      if (hasEfi) {
        setPixModal({ open: true, txid: "", qrDataUrl: "", useEfi: true, status: "loading", errorMsg: "" });
        try {
          const data = await apiPost("/api/pix/cobrar", { amount: total });
          const qrStr = data.imagemQrcode
            ? `data:image/png;base64,${data.imagemQrcode}`
            : await QRCodeLib.toDataURL(data.qrcode, { errorCorrectionLevel: "M", margin: 2, width: 240 });
          setPixModal(m => ({ ...m, txid: data.txid, qrDataUrl: qrStr, status: "aguardando" }));
          startPixPolling(data.txid);
        } catch (e: any) {
          setPixModal(INITIAL_PIX);
          toast({ title: "Erro ao criar cobrança PIX", description: e.message, variant: "destructive" });
        }
      } else {
        const pixKey = settings?.pixKey;
        if (!guard(!!pixKey, {
          title: "Chave PIX não cadastrada",
          description: "Cadastre sua chave PIX para gerar QR Codes no caixa.",
          navigateTo: "/configuracoes-bancarias",
          actionLabel: "Ir para Bancário →",
        })) return;
        const payload = buildPixPayload(pixKey, total, settings?.storeName || settings?.companyName || "LOJA");
        const qrDataUrl = await QRCodeLib.toDataURL(payload, { errorCorrectionLevel: "M", margin: 2, width: 240 });
        setPixModal({ open: true, txid: "", qrDataUrl, useEfi: false, status: "aguardando", errorMsg: "" });
      }
      return;
    }

    if (payMethod === "credito" || payMethod === "debito") {
      const cardType = payMethod === "credito" ? "credit_card" : "debit_card";
      const isMP = settings?.cardProvider === "mercadopago" && settings?.mercadopagoAccessToken && settings?.mercadopagoDeviceId;

      if (isMP) {
        setCardModal({ open: true, intentId: "", type: payMethod as any, status: "loading", useMP: true, errorMsg: "" });
        try {
          const data = await apiPost("/api/card/cobrar", { amount: total, type: cardType });
          setCardModal(m => ({ ...m, intentId: data.id, status: "aguardando" }));
          startCardPolling(data.id);
        } catch (e: any) {
          setCardModal(INITIAL_CARD);
          toast({ title: "Erro ao enviar para maquininha", description: e.message, variant: "destructive" });
        }
      } else {
        setCardModal({ open: true, intentId: "", type: payMethod as any, status: "aguardando", useMP: false, errorMsg: "" });
      }
      return;
    }

    await registerSale();
  }

  function cancelPayment() {
    stopAllPolling();
    setPixModal(INITIAL_PIX);
    setCardModal(INITIAL_CARD);
    setNotApproved(true);
    setTimeout(() => setNotApproved(false), 6000);
  }

  async function confirmManual() {
    stopAllPolling();
    setPixModal(m => ({ ...m, open: false }));
    setCardModal(m => ({ ...m, open: false }));
    await registerSale();
  }

  function printReceipt() {
    setReceiptOpen(true);
  }

  function doPrint() {
    const company = settings?.storeName || settings?.companyName || "Minha Empresa";
    const rows = cart.map(i => `<div style="display:flex;justify-content:space-between;margin:4px 0;"><span>${i.name} x${i.quantity}</span><span>R$ ${(i.price * i.quantity).toFixed(2)}</span></div>`).join("");
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"/><style>*{margin:0;padding:0;box-sizing:border-box;}body{font-family:'Courier New',monospace;font-size:12px;padding:16px;max-width:320px;}.center{text-align:center;}.bold{font-weight:700;}.line{border-top:1px dashed;margin:8px 0;}</style></head><body>
<div class="center bold">${company}</div><div class="line"></div><div class="center bold">CUPOM NÃO FISCAL</div><div class="line"></div>
${clientName ? `<p>Cliente: ${clientName}</p><div class="line"></div>` : ""}${rows}<div class="line"></div>
${discountAmt > 0 ? `<div style="display:flex;justify-content:space-between;"><span>Subtotal</span><span>R$ ${subtotal.toFixed(2)}</span></div><div style="display:flex;justify-content:space-between;"><span>Desconto</span><span>-R$ ${discountAmt.toFixed(2)}</span></div>` : ""}
<div style="display:flex;justify-content:space-between;" class="bold"><span>TOTAL</span><span>R$ ${total.toFixed(2)}</span></div>
<div style="display:flex;justify-content:space-between;"><span>Pagamento:</span><span>${PAYMENT_METHODS.find(p => p.key === payMethod)?.label}</span></div>
${change > 0 ? `<div style="display:flex;justify-content:space-between;"><span>Troco:</span><span>R$ ${change.toFixed(2)}</span></div>` : ""}
<div class="line"></div><div class="center">${settings?.receiptFooter || "Obrigado pela preferência!"}</div>
<script>window.onload=function(){window.print();}</script></body></html>`;
    const w = window.open("", "_blank", "width=380,height=600");
    if (w) { w.document.write(html); w.document.close(); }
  }

  function shareReceipt() {
    const company = settings?.storeName || settings?.companyName || "Minha Empresa";
    const lines = [
      company, "── CUPOM NÃO FISCAL ──",
      clientName ? `Cliente: ${clientName}` : "",
      ...cart.map(i => `${i.name} x${i.quantity}  R$ ${(i.price * i.quantity).toFixed(2)}`),
      "─────────────────────",
      discountAmt > 0 ? `Subtotal: R$ ${subtotal.toFixed(2)}` : "",
      discountAmt > 0 ? `Desconto: -R$ ${discountAmt.toFixed(2)}` : "",
      `TOTAL: R$ ${total.toFixed(2)}`,
      `Pagamento: ${PAYMENT_METHODS.find(p => p.key === payMethod)?.label}`,
      change > 0 ? `Troco: R$ ${change.toFixed(2)}` : "",
      "─────────────────────",
      settings?.receiptFooter || "Obrigado pela preferência!",
    ].filter(Boolean).join("\n");
    if (navigator.share) {
      navigator.share({ title: "Cupom", text: lines }).catch(() => {});
    } else {
      navigator.clipboard.writeText(lines);
      toast({ title: "Cupom copiado!" });
    }
  }

  const provider = settings?.cardProvider ?? "manual";
  const providerLabel = PROVIDER_LABELS[provider] ?? "Maquininha";
  const isCardMethod = payMethod === "credito" || payMethod === "debito";

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (pixModal.open || cardModal.open || returnOpen || scaleSettingsOpen || receiptOpen) {
        if (e.key === "Escape") {
          setScaleSettingsOpen(false);
          setReceiptOpen(false);
        }
        return;
      }
      if (e.key === "F2") {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      } else if (e.key === "F4") {
        e.preventDefault();
        clientSelectRef.current?.focus();
      } else if (e.key === "F6") {
        e.preventDefault();
        setPayMethod("dinheiro");
      } else if (e.key === "F7") {
        e.preventDefault();
        setPayMethod("pix");
      } else if (e.key === "F8") {
        e.preventDefault();
        setPayMethod("credito");
      } else if (e.key === "F9") {
        e.preventDefault();
        setPayMethod("debito");
      } else if (e.key === "F10") {
        e.preventDefault();
        if ((cart.length > 0 || activeOrder) && !isSaving && !success) {
          finalizeSale();
        }
      } else if (e.key === "Escape") {
        setSearch("");
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  return (
    <DashboardLayout>
      <PDVReturnDialog key={returnOpen ? "open" : "closed"} open={returnOpen} onOpenChange={setReturnOpen} />

      {/* Scale barcode settings modal */}
      <ModalPortal open={scaleSettingsOpen} onClose={() => setScaleSettingsOpen(false)}>
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-[#0f0f14] border border-white/10 rounded-2xl p-6 w-full max-w-md max-h-[90vh] overflow-y-auto shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Scale className="w-5 h-5 text-violet-400" /> Etiquetas de Balança
              </h2>
              <button onClick={() => setScaleSettingsOpen(false)} className="text-muted-foreground hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Configure o padrão EAN-13 (iniciado por 2) impresso pela sua balança. O código do produto na etiqueta é buscado pelo campo SKU ou ID do produto.
            </p>
            <div className="space-y-3">
              <div>
                <p className="text-xs font-semibold text-white/80 mb-1.5">Tipo de informação na etiqueta</p>
                <div className="grid grid-cols-2 gap-2">
                  {([
                    { id: "price", label: "Valor (R$)", desc: "Ex: 01250 = R$ 12,50" },
                    { id: "weight", label: "Peso (kg)", desc: "Ex: 00500 = 0,500 kg" },
                  ] as Array<{ id: ScaleBarcodeMode; label: string; desc: string }>).map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateScaleConfig({ mode: opt.id })}
                      className={cn(
                        "p-3 rounded-xl border text-left transition-all",
                        scaleConfig.mode === opt.id
                          ? "border-violet-500/50 bg-violet-500/15 text-white"
                          : "border-white/10 bg-white/5 text-muted-foreground hover:text-white"
                      )}
                    >
                      <p className="text-xs font-bold">{opt.label}</p>
                      <p className="text-[11px] opacity-75 mt-0.5">{opt.desc}</p>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold text-white/80 mb-1.5">Dígitos do código do produto</p>
                <div className="grid grid-cols-2 gap-2">
                  {([
                    { id: 5, label: "5 dígitos", desc: "2 CCCCC VVVVVV D" },
                    { id: 4, label: "4 dígitos", desc: "2 CCCC VVVVVVV D" },
                  ] as Array<{ id: ScaleCodeDigits; label: string; desc: string }>).map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateScaleConfig({ codeDigits: opt.id })}
                      className={cn(
                        "p-3 rounded-xl border text-left transition-all",
                        scaleConfig.codeDigits === opt.id
                          ? "border-violet-500/50 bg-violet-500/15 text-white"
                          : "border-white/10 bg-white/5 text-muted-foreground hover:text-white"
                      )}
                    >
                      <p className="text-xs font-bold">{opt.label}</p>
                      <p className="text-[11px] font-mono opacity-75 mt-0.5">{opt.desc}</p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <Button className="w-full bg-violet-600 hover:bg-violet-500" onClick={() => setScaleSettingsOpen(false)}>
              Salvar configuração
            </Button>
          </div>
        </div>
      </ModalPortal>

      {/* PDV Top Toolbar */}
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <Button
          variant={fastMode ? "default" : "outline"}
          className={cn(
            "text-xs h-9",
            fastMode
              ? "bg-violet-600 hover:bg-violet-500 text-white shadow-lg shadow-violet-600/20"
              : "border-violet-500/30 text-violet-200 hover:bg-violet-500/10"
          )}
          onClick={toggleFastMode}
        >
          <ScanBarcode className="w-4 h-4 mr-1.5" />
          {fastMode ? "Caixa Rápido: Ativo" : "Modo Caixa Rápido"}
        </Button>

        <Button
          variant="outline"
          className="text-xs h-9 border-white/10 text-muted-foreground hover:text-white"
          onClick={() => setScaleSettingsOpen(true)}
        >
          <Scale className="w-4 h-4 mr-1.5 text-violet-400" />
          Balança: {scaleConfig.mode === "weight" ? "Peso (kg)" : "Valor (R$)"} · {scaleConfig.codeDigits}d
        </Button>

        <Button
          variant="outline"
          size="icon"
          className="h-9 w-9 border-white/10 text-muted-foreground hover:text-white"
          onClick={toggleBeep}
          title={beepEnabled ? "Desativar som de bip" : "Ativar som de bip"}
        >
          {beepEnabled ? <Volume2 className="w-4 h-4 text-emerald-400" /> : <VolumeX className="w-4 h-4" />}
        </Button>

        <Button variant="outline" className="text-xs h-9 border-purple-500/30 ml-auto" onClick={() => setReturnOpen(true)}>
          Devolução e Troca
        </Button>
      </div>

      <div className="flex flex-col md:flex-row gap-3 md:gap-4 md:h-[calc(100vh-8rem)] md:overflow-hidden">

        {/* PIX Modal */}
        <ModalPortal open={pixModal.open}>
          <div role="dialog" aria-modal="true" className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
            <div className="bg-[#0f0f14] border border-white/10 rounded-2xl p-6 w-full max-w-sm max-h-[90vh] overflow-y-auto shadow-2xl flex flex-col items-center gap-4">
              <div className="flex items-center gap-2 w-full">
                <Smartphone className="w-5 h-5 text-emerald-400" />
                <h2 className="text-lg font-bold text-white">Pagamento PIX</h2>
                {pixModal.useEfi && (
                  <span className="ml-auto flex items-center gap-1 text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full">
                    <Zap className="w-3 h-3" /> Automático
                  </span>
                )}
              </div>
              <div className="relative">
                {pixModal.status === "loading" ? (
                  <div className="w-56 h-56 bg-white/5 rounded-xl flex flex-col items-center justify-center gap-2">
                    <Loader2 className="w-10 h-10 text-emerald-400 animate-spin" />
                    <p className="text-xs text-muted-foreground">Gerando cobrança...</p>
                  </div>
                ) : pixModal.qrDataUrl ? (
                  <div className={cn("bg-white rounded-xl p-3 transition-all", pixModal.status === "aprovado" && "opacity-30")}>
                    <img src={pixModal.qrDataUrl} alt="QR Code PIX" className="w-56 h-56" />
                  </div>
                ) : (
                  <div className="w-56 h-56 bg-white/5 rounded-xl flex items-center justify-center"><QrCode className="w-16 h-16 text-white/20" /></div>
                )}
                {pixModal.status === "aprovado" && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="bg-emerald-500 rounded-full p-4"><Check className="w-12 h-12 text-white" /></div>
                  </div>
                )}
              </div>
              <div className="w-full bg-black/30 rounded-lg p-3 border border-white/5">
                <p className="text-xs text-muted-foreground mb-0.5">Total a receber</p>
                <p className="text-2xl font-bold text-emerald-400">{formatCurrency(total)}</p>
              </div>
              <div className={cn("w-full rounded-lg px-3 py-2.5 flex items-center gap-2 text-xs",
                pixModal.status === "aprovado" ? "bg-emerald-500/15 border border-emerald-500/40 text-emerald-400"
                : pixModal.status === "verificando" ? "bg-blue-500/10 border border-blue-500/20 text-blue-300"
                : "bg-amber-500/10 border border-amber-500/20 text-amber-300")}>
                {(pixModal.status === "verificando" || pixModal.status === "loading") ? <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  : pixModal.status === "aprovado" ? <Check className="w-3.5 h-3.5 shrink-0" />
                  : <AlertCircle className="w-3.5 h-3.5 shrink-0" />}
                <span>{{ idle: "", loading: "Criando cobrança...", aguardando: "Aguardando pagamento...", verificando: "Verificando...", aprovado: "Pagamento aprovado! ✓", cancelado: "Cancelado" }[pixModal.status]}</span>
                {pixModal.useEfi && pixModal.status === "aguardando" && <span className="ml-auto text-muted-foreground">verificando a cada 4s</span>}
              </div>
              {!pixModal.useEfi && pixModal.status !== "aprovado" && (
                <div className="w-full bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2.5 flex gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <p className="text-xs text-amber-300">Confirme o recebimento antes de liberar. A venda só registra ao clicar <strong>"Recebi o PIX"</strong>.</p>
                </div>
              )}
              {pixModal.status !== "aprovado" && (
                <div className="flex gap-3 w-full">
                  <Button variant="outline" className="flex-1 border-red-500/30 text-red-400 hover:bg-red-500/10" onClick={cancelPayment}>
                    <X className="w-4 h-4 mr-1" /> Não Aprovado
                  </Button>
                  {!pixModal.useEfi && (
                    <Button className="flex-1 bg-emerald-600 hover:bg-emerald-700 font-bold" onClick={confirmManual} disabled={isSaving}>
                      <Check className="w-4 h-4 mr-1" />{isSaving ? "Registrando..." : "Recebi o PIX ✓"}
                    </Button>
                  )}
                </div>
              )}
            </div>
          </div>
        </ModalPortal>

        {/* Card Modal */}
        <ModalPortal open={cardModal.open}>
          <div role="dialog" aria-modal="true" className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
            <div className="bg-[#0f0f14] border border-white/10 rounded-2xl p-6 w-full max-w-sm max-h-[90vh] overflow-y-auto shadow-2xl flex flex-col gap-4">
              <div className="flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-sky-400" />
                <h2 className="text-lg font-bold text-white">
                  Cartão de {cardModal.type === "credito" ? "Crédito" : "Débito"}
                </h2>
                {cardModal.useMP && (
                  <span className="ml-auto flex items-center gap-1 text-xs text-sky-400 bg-sky-500/10 border border-sky-500/20 px-2 py-0.5 rounded-full">
                    <Zap className="w-3 h-3" /> Automático
                  </span>
                )}
              </div>

              {/* Amount */}
              <div className="bg-black/30 rounded-xl p-4 border border-white/5 text-center">
                <p className="text-xs text-muted-foreground mb-1">Valor a cobrar na maquininha</p>
                <p className="text-3xl font-bold text-sky-400">{formatCurrency(total)}</p>
                <p className="text-xs text-muted-foreground mt-1">{providerLabel} — {cardModal.type === "credito" ? "Crédito" : "Débito"}</p>
              </div>

              {/* Status */}
              {cardModal.status === "loading" && (
                <div className="flex flex-col items-center gap-2 py-4">
                  <Loader2 className="w-8 h-8 text-sky-400 animate-spin" />
                  <p className="text-xs text-muted-foreground">Enviando para a maquininha...</p>
                </div>
              )}

              {(cardModal.status === "aguardando" || cardModal.status === "verificando") && (
                <div className={cn("flex items-center gap-2 rounded-lg px-3 py-2.5 text-xs border",
                  cardModal.status === "verificando"
                    ? "bg-blue-500/10 border-blue-500/20 text-blue-300"
                    : "bg-amber-500/10 border-amber-500/20 text-amber-300")}>
                  {cardModal.status === "verificando"
                    ? <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    : <AlertCircle className="w-3.5 h-3.5 shrink-0" />}
                  <span>{cardModal.status === "verificando" ? "Verificando aprovação..." : cardModal.useMP ? "Aguardando pagamento na maquininha..." : `Passe o cartão na ${providerLabel} e confirme abaixo`}</span>
                  {cardModal.useMP && cardModal.status === "aguardando" && <span className="ml-auto text-muted-foreground">a cada 4s</span>}
                </div>
              )}

              {cardModal.status === "aprovado" && (
                <div className="flex items-center justify-center gap-3 bg-emerald-500/15 border border-emerald-500/40 rounded-xl py-4">
                  <div className="bg-emerald-500 rounded-full p-2"><Check className="w-6 h-6 text-white" /></div>
                  <p className="text-emerald-400 font-bold">Pagamento aprovado!</p>
                </div>
              )}

              {cardModal.status === "recusado" && (
                <div className="bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2.5 flex gap-2">
                  <X className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold text-red-400">Cartão recusado / cancelado</p>
                    <p className="text-xs text-red-300/70 mt-0.5">A venda não foi registrada. Tente novamente.</p>
                  </div>
                </div>
              )}

              {cardModal.status !== "aprovado" && (
                <div className="flex gap-3">
                  <Button variant="outline" className="flex-1 border-red-500/30 text-red-400 hover:bg-red-500/10" onClick={cancelPayment}>
                    <X className="w-4 h-4 mr-1" /> {cardModal.status === "recusado" ? "Fechar" : "Recusado"}
                  </Button>
                  {!cardModal.useMP && cardModal.status !== "recusado" && (
                    <Button className="flex-1 bg-sky-600 hover:bg-sky-700 font-bold" onClick={confirmManual} disabled={isSaving}>
                      <Check className="w-4 h-4 mr-1" />{isSaving ? "Registrando..." : "Aprovado ✓"}
                    </Button>
                  )}
                </div>
              )}
            </div>
          </div>
        </ModalPortal>

        {/* Receipt Modal */}
        <ModalPortal open={receiptOpen} onClose={() => setReceiptOpen(false)}>
          <div role="dialog" aria-modal="true" className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
            <div className="bg-[#0f0f14] border border-white/10 rounded-2xl w-full max-w-sm shadow-2xl flex flex-col max-h-[90vh]">
              <div className="flex items-center justify-between px-5 pt-5 pb-3 border-b border-white/5">
                <div className="flex items-center gap-2">
                  <Printer className="w-5 h-5 text-white/60" />
                  <h2 className="text-base font-bold text-white">Cupom</h2>
                </div>
                <button onClick={() => setReceiptOpen(false)} className="text-muted-foreground hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="overflow-y-auto flex-1 p-5">
                <div className="font-mono text-xs text-white/80 bg-black/40 border border-white/5 rounded-xl p-4 space-y-0.5 leading-relaxed">
                  <p className="text-center font-bold text-white text-sm">{settings?.storeName || settings?.companyName || "Minha Empresa"}</p>
                  <p className="text-center text-white/40">{'─'.repeat(30)}</p>
                  <p className="text-center font-bold text-white/70">CUPOM NÃO FISCAL</p>
                  <p className="text-center text-white/40">{'─'.repeat(30)}</p>
                  {clientName && <p>Cliente: {clientName}</p>}
                  <div className="py-1 space-y-1">
                    {cart.map(i => (
                      <div key={i.productId} className="flex justify-between gap-2">
                        <span className="flex-1">{i.name} x{i.quantity}</span>
                        <span className="shrink-0">R$ {(i.price * i.quantity).toFixed(2)}</span>
                      </div>
                    ))}
                  </div>
                  <p className="text-white/40">{'─'.repeat(30)}</p>
                  {discountAmt > 0 && <>
                    <div className="flex justify-between"><span>Subtotal</span><span>R$ {subtotal.toFixed(2)}</span></div>
                    <div className="flex justify-between"><span>Desconto</span><span>-R$ {discountAmt.toFixed(2)}</span></div>
                  </>}
                  <div className="flex justify-between font-bold text-white text-sm pt-0.5">
                    <span>TOTAL</span><span>R$ {total.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between"><span>Pagamento</span><span>{PAYMENT_METHODS.find(p => p.key === payMethod)?.label}</span></div>
                  {change > 0 && <div className="flex justify-between"><span>Troco</span><span>R$ {change.toFixed(2)}</span></div>}
                  <p className="text-white/40">{'─'.repeat(30)}</p>
                  <p className="text-center text-white/50">{settings?.receiptFooter || "Obrigado pela preferência!"}</p>
                </div>
              </div>
              <div className="flex gap-2 p-4 border-t border-white/5">
                <Button variant="outline" className="flex-1 border-white/10 text-muted-foreground hover:text-white text-sm" onClick={shareReceipt}>
                  <Share2 className="w-4 h-4 mr-1.5" /> Compartilhar
                </Button>
                <Button className="flex-1 bg-white text-black hover:bg-white/90 font-bold text-sm" onClick={doPrint}>
                  <Printer className="w-4 h-4 mr-1.5" /> Imprimir
                </Button>
              </div>
            </div>
          </div>
        </ModalPortal>

        {/* ── Mobile tab bar (hidden on desktop) ── */}
        <div className="md:hidden shrink-0 flex gap-1 bg-black/20 border border-white/5 rounded-2xl p-1">
          <button
            onClick={() => setMobileTab("produtos")}
            className={cn("flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold transition-all",
              mobileTab === "produtos"
                ? "bg-emerald-600 text-white shadow"
                : "text-muted-foreground hover:text-white")}
          >
            <Search className="w-4 h-4" /> Produtos
          </button>
          <button
            onClick={() => setMobileTab("carrinho")}
            className={cn("flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold transition-all relative",
              mobileTab === "carrinho"
                ? "bg-emerald-600 text-white shadow"
                : "text-muted-foreground hover:text-white")}
          >
            <ShoppingCart className="w-4 h-4" /> Carrinho
            {cart.length > 0 && (
              <span className="absolute top-1.5 right-3 min-w-[18px] h-[18px] bg-white text-emerald-700 text-[10px] font-black rounded-full flex items-center justify-center px-1">
                {cart.reduce((a, i) => a + i.quantity, 0)}
              </span>
            )}
          </button>
        </div>

        {/* Products / Fast Cashier panel */}
        <div className={cn("flex-1 flex flex-col min-w-0 space-y-3 pb-28 md:pb-0",
          mobileTab === "carrinho" ? "hidden md:flex" : "flex")}>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-display font-bold text-white hidden md:flex items-center gap-2 shrink-0">
              {fastMode ? <ScanBarcode className="w-7 h-7 text-violet-400" /> : <ShoppingCart className="w-7 h-7 text-emerald-400" />}
              {fastMode ? "Caixa Rápido" : "PDV"}
            </h1>
            <div className="relative flex-1">
              {fastMode
                ? <ScanBarcode className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-violet-400" />
                : <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />}
              <Input
                ref={searchRef}
                value={search}
                onChange={e => setSearch(e.target.value)}
                onKeyDown={e => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleBarcodeSubmit();
                  }
                }}
                placeholder={fastMode
                  ? "Bipe o código de barras, etiqueta de balança (2...) ou digite 3*código e Enter..."
                  : "Buscar produto, SKU, etiqueta de balança (Enter para adicionar)..."}
                className={cn(
                  "bg-black/30 text-white",
                  fastMode
                    ? "pl-11 h-12 text-base border-violet-500/40 focus-visible:ring-violet-500"
                    : "pl-9 border-white/10"
                )}
              />
            </div>
            {fastMode && (
              <Button
                type="button"
                className="h-12 px-4 bg-violet-600 hover:bg-violet-500 shrink-0"
                onClick={() => handleBarcodeSubmit()}
              >
                Lançar
              </Button>
            )}
          </div>

          {fastMode && (
            <div className="space-y-2">
              {/* Keyboard shortcuts bar */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-[11px] text-muted-foreground">
                <span className="flex items-center gap-1 text-violet-300 font-semibold">
                  <Keyboard className="w-3.5 h-3.5" /> Atalhos:
                </span>
                <span><kbd className="px-1 py-0.5 rounded bg-white/10 text-white font-mono">F2</kbd> Leitor</span>
                <span><kbd className="px-1 py-0.5 rounded bg-white/10 text-white font-mono">F4</kbd> Cliente</span>
                <span><kbd className="px-1 py-0.5 rounded bg-white/10 text-white font-mono">F6</kbd> Dinheiro</span>
                <span><kbd className="px-1 py-0.5 rounded bg-white/10 text-white font-mono">F7</kbd> PIX</span>
                <span><kbd className="px-1 py-0.5 rounded bg-white/10 text-white font-mono">F8</kbd> Crédito</span>
                <span><kbd className="px-1 py-0.5 rounded bg-white/10 text-white font-mono">F9</kbd> Débito</span>
                <span><kbd className="px-1 py-0.5 rounded bg-white/10 text-white font-mono">F10</kbd> Finalizar</span>
                <span><kbd className="px-1 py-0.5 rounded bg-white/10 text-white font-mono">3*cód</kbd> Multiplicar</span>
              </div>

              {/* Last scanned display */}
              {lastScanned && (
                <div className="rounded-xl bg-violet-500/10 border border-violet-500/30 px-4 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[10px] uppercase tracking-wider text-violet-300 font-semibold">Último item lançado</p>
                    <p className="text-base font-bold text-white truncate">{lastScanned.name}</p>
                    {lastScanned.badge && <p className="text-xs text-violet-200/80">{lastScanned.badge}</p>}
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs text-muted-foreground">{lastScanned.qty}x</p>
                    <p className="text-xl font-display font-bold text-emerald-400">{formatCurrency(lastScanned.lineTotal)}</p>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex-1 overflow-y-auto">
            {fastMode ? (
              <div className="space-y-1.5">
                {filteredProducts.map(p => {
                  const inCart = cart.find(i => i.productId === p.id && !i.scaleBarcode);
                  return (
                    <button
                      key={p.id}
                      onClick={() => addToCart(p)}
                      className={cn(
                        "w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border text-left transition-all",
                        inCart ? "border-emerald-500/40 bg-emerald-500/10" : "border-white/5 bg-black/20 hover:border-violet-500/30 hover:bg-white/5"
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-white truncate">{p.name}</p>
                        <p className="text-xs text-muted-foreground flex items-center gap-2">
                          {(p as any).sku && <span className="font-mono">SKU: {(p as any).sku}</span>}
                          <span>Est: {p.stock}</span>
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-bold text-emerald-400">{formatCurrency(parseFloat(p.price))}</p>
                        {inCart && <p className="text-[11px] text-emerald-300 font-semibold">{inCart.quantity} no caixa</p>}
                      </div>
                    </button>
                  );
                })}
                {filteredProducts.length === 0 && (
                  <div className="py-10 text-center text-muted-foreground text-sm">
                    Nenhum produto encontrado.
                  </div>
                )}
              </div>
            ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2 md:gap-2">
              {filteredProducts.map(p => {
                const inCart = cart.find(i => i.productId === p.id && !i.scaleBarcode);
                return (
                  <button key={p.id} onClick={() => { addToCart(p); }}
                    className={cn("rounded-xl border text-left transition-all active:scale-[0.96] overflow-hidden flex flex-col",
                      "min-h-[80px] md:min-h-0",
                      inCart ? "border-emerald-500/40 bg-emerald-500/10" : "border-white/5 bg-black/20 hover:border-white/10")}>
                    {(p as any).imageUrl ? (
                      <div className="w-full h-20 md:h-16 overflow-hidden flex-shrink-0">
                        <img
                          src={`${BASE}/api/storage${(p as any).imageUrl}`}
                          alt={p.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ) : null}
                    <div className="p-3 md:p-2 flex-1 flex flex-col justify-between">
                      <p className="text-sm md:text-xs text-white font-medium leading-tight line-clamp-2 mb-1">{p.name}</p>
                      <div>
                        <p className="text-base md:text-sm font-bold text-emerald-400">{formatCurrency(parseFloat(p.price))}</p>
                        {p.stock !== undefined && <p className="text-xs text-muted-foreground mt-0.5">Est: {p.stock}</p>}
                        {inCart && (
                          <p className="text-xs text-emerald-400 font-bold mt-1 flex items-center gap-1">
                            <Check className="w-3 h-3" /> {inCart.quantity} no carr.
                          </p>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
              {filteredProducts.length === 0 && (
                <div className="col-span-full py-12 text-center text-muted-foreground">
                  <Search className="w-10 h-10 mx-auto mb-2 opacity-20" /><p>Nenhum produto encontrado.</p>
                </div>
              )}
            </div>
            )}
          </div>
        </div>

        {/* Mobile sticky bottom bar — shown on produtos tab when cart has items */}
        {cart.length > 0 && mobileTab === "produtos" && (
          <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 p-3 bg-[#0f0f14]/95 border-t border-white/10 backdrop-blur-sm flex items-center gap-3">
            <div className="flex-1">
              <p className="text-xs text-muted-foreground">{cart.reduce((a, i) => a + i.quantity, 0)} item(s)</p>
              <p className="text-lg font-bold text-emerald-400">{formatCurrency(total)}</p>
            </div>
            <button
              onClick={() => setMobileTab("carrinho")}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-5 py-3 rounded-xl text-sm flex items-center gap-2"
            >
              <ShoppingCart className="w-4 h-4" /> Ver Carrinho
            </button>
          </div>
        )}

        {/* Cart panel */}
        <div className={cn("w-full md:w-80 shrink-0 flex flex-col gap-3 overflow-y-auto md:overflow-visible pb-4 md:pb-0",
          mobileTab === "produtos" ? "hidden md:flex" : "flex")}>
          <Card className="bg-black/20 border-white/5">
            <CardContent className="p-3 space-y-2">
              <select ref={clientSelectRef} value={clientId || ""} onChange={e => { const id = parseInt(e.target.value); const c = (clients as any[]).find(x => x.id === id); setClientId(id || null); setClientName(c?.name || ""); }}
                className="w-full bg-black/30 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-white">
                <option value="">Cliente (opcional)</option>
                {(clients as any[]).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </CardContent>
          </Card>

          <Card className="bg-black/20 border-white/5 flex-1 flex flex-col min-h-0">
            <CardContent className="p-3 flex flex-col h-full">
              {activeOrder ? (
                <div className="space-y-3 flex-1 flex flex-col">
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Wrench className="w-4 h-4 text-violet-400 shrink-0" />
                      <p className="text-xs font-bold text-white truncate">
                        Cobrança OS #{String(activeOrder.id).padStart(4, "0")}
                      </p>
                    </div>
                    <Button size="sm" variant="ghost" className="h-6 text-xs text-muted-foreground hover:text-red-400 px-2" onClick={() => setLocation("/pdv")}>
                      <X className="w-3 h-3 mr-1" /> Sair da OS
                    </Button>
                  </div>
                  <div className="rounded-xl bg-violet-500/10 border border-violet-500/25 p-2.5 space-y-1 text-xs">
                    <p className="font-semibold text-white">{activeOrder.clientName}</p>
                    <p className="text-violet-200/80">{activeOrder.vehicleLabel || activeOrder.device}</p>
                    {activeOrder.pdvPaidAt && (
                      <p className="text-amber-300 font-semibold mt-1">Esta OS já foi cobrada no PDV.</p>
                    )}
                  </div>
                  <div className="flex-1 overflow-y-auto space-y-1.5 text-xs">
                    <div className="flex items-center justify-between p-2 rounded-lg bg-white/5">
                      <div>
                        <p className="text-white font-medium">Mão de obra / Serviço</p>
                        <p className="text-[11px] text-muted-foreground">{activeOrder.service || activeOrder.problem}</p>
                      </div>
                      <span className="font-bold text-white">{formatCurrency(Number(activeOrder.price || 0))}</span>
                    </div>
                    {(activeOrder.parts || []).map((part: any) => (
                      <div key={part.id} className="flex items-center justify-between p-2 rounded-lg bg-white/5">
                        <div className="min-w-0 pr-2">
                          <p className="text-white font-medium truncate">{part.productName}</p>
                          <p className="text-[10px] text-emerald-300">{part.quantity}x {formatCurrency(part.unitPrice)} · peça reservada</p>
                        </div>
                        <span className="font-bold text-white shrink-0">{formatCurrency(part.subtotal)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <>
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-semibold text-white">Carrinho ({cart.length} item(s))</p>
                {cart.length > 0 && (
                  <Button size="sm" variant="ghost" className="h-6 text-xs text-muted-foreground hover:text-red-400 px-2" onClick={clearCart}>
                    <X className="w-3 h-3 mr-1" /> Limpar
                  </Button>
                )}
              </div>
              <div className="flex-1 overflow-y-auto space-y-1.5 min-h-0">
                {cart.length === 0 ? (
                  <div className="py-6 text-center text-muted-foreground">
                    <ShoppingCart className="w-8 h-8 mx-auto mb-1 opacity-20" />
                    <p className="text-xs">Selecione ou bipe produtos ao lado</p>
                  </div>
                ) : cart.map(item => {
                  const lineTotal = item.customTotal ?? item.price * item.quantity;
                  return (
                  <div key={item.lineKey} className="flex items-center gap-2 p-2 bg-white/3 rounded-lg">
                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-white font-medium truncate">{item.name}</p>
                      {item.scaleBadge ? (
                        <p className="text-[10px] text-violet-300 truncate">{item.scaleBadge}</p>
                      ) : (
                        <p className="text-xs text-emerald-400">{formatCurrency(item.price)}</p>
                      )}
                    </div>
                    {!item.scaleBarcode ? (
                      <div className="flex items-center gap-1">
                        <Button size="icon" variant="ghost" className="h-5 w-5 hover:bg-white/10" onClick={() => updateQty(item.lineKey, -1)}><Minus className="w-2.5 h-2.5" /></Button>
                        <span className="text-xs text-white w-5 text-center">{item.quantity}</span>
                        <Button size="icon" variant="ghost" className="h-5 w-5 hover:bg-white/10" onClick={() => updateQty(item.lineKey, 1)}><Plus className="w-2.5 h-2.5" /></Button>
                      </div>
                    ) : (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-violet-500/20 text-violet-300 font-mono">1x</span>
                    )}
                    <p className="text-xs font-bold text-white w-14 text-right shrink-0">{formatCurrency(lineTotal)}</p>
                    <Button size="icon" variant="ghost" className="h-5 w-5 text-muted-foreground hover:text-red-400 shrink-0" onClick={() => removeItem(item.lineKey)}><Trash2 className="w-2.5 h-2.5" /></Button>
                  </div>
                  );
                })}
              </div>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="bg-black/20 border-white/5">
            <CardContent className="p-3 space-y-2">
              <div className="flex gap-2 items-center">
                <label className="text-xs text-muted-foreground shrink-0">Desconto R$</label>
                <Input type="number" value={discount}
                  onChange={e => { if (!appliedCoupon) setDiscount(e.target.value); }}
                  readOnly={!!appliedCoupon}
                  placeholder="0,00"
                  className={cn("bg-black/30 border-white/10 text-white h-7 text-xs", appliedCoupon && "opacity-60 cursor-not-allowed")} />
              </div>

              {/* Coupon section — only shown if there are active coupons */}
              {activeCoupons.length > 0 && (
                <div className="space-y-1.5">
                  {!appliedCoupon ? (
                    <div className="relative">
                      <button
                        onClick={() => setCouponPickerOpen(p => !p)}
                        disabled={couponLoading}
                        className="w-full flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-dashed border-white/15 text-xs text-muted-foreground hover:border-primary/40 hover:text-primary transition-all"
                      >
                        {couponLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Tag className="w-3 h-3" />}
                        <span className="flex-1 text-left">Selecionar Cupom de Desconto</span>
                        <ChevronDown className={cn("w-3 h-3 transition-transform", couponPickerOpen && "rotate-180")} />
                      </button>
                      {couponPickerOpen && (
                        <div className="absolute bottom-full mb-1 left-0 right-0 z-20 bg-[#0f0f14] border border-white/10 rounded-xl shadow-2xl overflow-hidden max-h-52 overflow-y-auto">
                          {activeCoupons.map(c => (
                            <button
                              key={c.id}
                              onClick={() => applyCoupon(c)}
                              disabled={couponLoading}
                              className="w-full flex items-center gap-2 px-3 py-2.5 text-left hover:bg-white/5 transition-colors border-b border-white/5 last:border-0"
                            >
                              <div className="w-7 h-7 rounded-lg bg-primary/15 flex items-center justify-center shrink-0">
                                <Tag className="w-3.5 h-3.5 text-primary" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-xs font-bold text-white font-mono">{c.code}</p>
                                <p className="text-[10px] text-muted-foreground truncate">{c.description || (c.type === "percent" ? `${c.value}% off` : `R$ ${parseFloat(c.value).toFixed(2)} off`)}</p>
                              </div>
                              <span className="text-[10px] font-semibold text-emerald-400 shrink-0">
                                {c.type === "percent" ? `${c.value}%` : `R$ ${parseFloat(c.value).toFixed(2)}`}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-primary/10 border border-primary/25">
                      <Tag className="w-3 h-3 text-primary shrink-0" />
                      <span className="text-xs font-bold text-primary font-mono flex-1">{appliedCoupon.code}</span>
                      {appliedCoupon.description && <span className="text-[10px] text-muted-foreground truncate">{appliedCoupon.description}</span>}
                      <button onClick={removeCoupon} className="text-muted-foreground hover:text-destructive transition-colors ml-1">
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-between items-center py-1 border-t border-white/10">
                {discountAmt > 0 && <div className="flex justify-between text-xs w-full text-muted-foreground"><span>Subtotal:</span><span>{formatCurrency(subtotal)}</span></div>}
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Total</span>
                <span className="text-xl font-bold text-emerald-400">{formatCurrency(total)}</span>
              </div>

              {/* Payment methods */}
              <div className="grid grid-cols-2 gap-1.5">
                {PAYMENT_METHODS.map(pm => (
                  <button key={pm.key} onClick={() => setPayMethod(pm.key)}
                    className={cn("flex items-center gap-1.5 p-2 rounded-lg text-xs border transition-all",
                      payMethod === pm.key ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-400" : "border-white/5 bg-white/3 text-muted-foreground hover:border-white/10")}>
                    <pm.icon className="w-3.5 h-3.5 shrink-0" />{pm.label}
                  </button>
                ))}
              </div>

              {/* Cash */}
              {payMethod === "dinheiro" && (
                <div className="flex gap-2 items-center">
                  <label className="text-xs text-muted-foreground shrink-0">Recebido R$</label>
                  <Input type="number" value={cashReceived} onChange={e => setCashReceived(e.target.value)}
                    placeholder={total.toFixed(2)} className="bg-black/30 border-white/10 text-white h-7 text-xs" />
                  {change > 0 && <span className="text-xs text-emerald-400 shrink-0">Troco: {formatCurrency(change)}</span>}
                </div>
              )}

              {/* PIX hint */}
              {payMethod === "pix" && !notApproved && (
                <div className={cn("flex items-center gap-1.5 text-xs rounded-lg px-2 py-1.5 border",
                  settings?.efiClientId && settings?.efiCertificateLoaded
                    ? "text-emerald-400 bg-emerald-500/5 border-emerald-500/20"
                    : "text-amber-400/80 bg-amber-500/5 border-amber-500/10")}>
                  {settings?.efiClientId && settings?.efiCertificateLoaded
                    ? <><Zap className="w-3.5 h-3.5 shrink-0" /> Verificação automática via Efí Bank</>
                    : <><QrCode className="w-3.5 h-3.5 shrink-0" /> QR Code manual — configure o Efí Bank para verificação automática</>}
                </div>
              )}

              {/* Card hint */}
              {isCardMethod && !notApproved && (
                <div className={cn("flex items-center gap-1.5 text-xs rounded-lg px-2 py-1.5 border",
                  provider === "mercadopago" && settings?.mercadopagoAccessToken
                    ? "text-sky-400 bg-sky-500/5 border-sky-500/20"
                    : "text-muted-foreground bg-white/3 border-white/5")}>
                  {provider === "mercadopago" && settings?.mercadopagoAccessToken
                    ? <><Zap className="w-3.5 h-3.5 shrink-0" /> Enviado automaticamente para {providerLabel}</>
                    : <><CreditCard className="w-3.5 h-3.5 shrink-0" /> {providerLabel} — confirmação manual após passar o cartão</>}
                </div>
              )}

              {/* Not approved alert */}
              {notApproved && (
                <div className="flex items-start gap-2 bg-red-500/10 border border-red-500/40 rounded-lg px-3 py-2.5 animate-pulse">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold text-red-400">Pagamento não aprovado</p>
                    <p className="text-xs text-red-300/70 mt-0.5">A venda <strong>não foi registrada</strong>. Tente novamente ou escolha outra forma.</p>
                  </div>
                  <button className="ml-auto text-red-400/50 hover:text-red-400" onClick={() => setNotApproved(false)}><X className="w-3.5 h-3.5" /></button>
                </div>
              )}

              {/* Action buttons */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <Button variant="outline" className="border-white/10 text-muted-foreground text-xs" onClick={printReceipt} disabled={cart.length === 0}>
                  <Printer className="w-3.5 h-3.5 mr-1" /> Imprimir
                </Button>
                <Button className={cn("text-xs font-bold", success ? "bg-emerald-600" : "bg-emerald-600 hover:bg-emerald-700")}
                  disabled={(!activeOrder && cart.length === 0) || Boolean(activeOrder?.pdvPaidAt) || isSaving || success} onClick={finalizeSale}>
                  {success ? <><Check className="w-3.5 h-3.5 mr-1" /> {activeOrder ? "OS Paga!" : "Venda OK!"}</>
                    : isSaving ? "Processando..."
                    : payMethod === "pix" ? <><QrCode className="w-3.5 h-3.5 mr-1" /> Gerar QR PIX</>
                    : isCardMethod ? <><CreditCard className="w-3.5 h-3.5 mr-1" /> Cobrar no Cartão</>
                    : activeOrder ? "Cobrar OS" : "Finalizar Venda"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardLayout>
  );
}
