export interface ParsedNfeItem {
  index: number;
  supplierCode: string;
  ean: string;
  name: string;
  unit: string;
  quantity: number;
  unitCost: number;
  totalCost: number;
}

export interface ParsedNfeBill {
  number: string;
  dueDate: string;
  amount: number;
}

export interface ParsedNfe {
  accessKey: string;
  invoiceNumber: string;
  series: string;
  issuedAt: string;
  supplier: {
    cnpj: string;
    name: string;
    tradeName: string;
    phone: string;
    address: string;
  };
  totals: {
    productsValue: number;
    freightValue: number;
    discountValue: number;
    invoiceTotal: number;
  };
  items: ParsedNfeItem[];
  bills: ParsedNfeBill[];
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .trim();
}

function extractTag(xml: string, tag: string): string {
  const re = new RegExp(`<(?:[a-zA-Z0-9_]+:)?${tag}\\b[^>]*>([\\s\\S]*?)</(?:[a-zA-Z0-9_]+:)?${tag}>`, "i");
  const match = xml.match(re);
  return match ? decodeXmlEntities(match[1]) : "";
}

function extractAllBlocks(xml: string, tag: string): string[] {
  const re = new RegExp(`<(?:[a-zA-Z0-9_]+:)?${tag}\\b[^>]*>[\\s\\S]*?</(?:[a-zA-Z0-9_]+:)?${tag}>`, "gi");
  return xml.match(re) ?? [];
}

function parseNumber(val: string): number {
  const cleaned = val.replace(",", ".").trim();
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

export function parseNfeXml(xmlInput: string): ParsedNfe {
  const xml = xmlInput.trim();
  if (!xml || !/<(?:[a-zA-Z0-9_]+:)?infNFe\b/i.test(xml)) {
    throw new Error("Arquivo XML inválido: estrutura de NF-e (<infNFe>) não encontrada.");
  }

  const infMatch = xml.match(/<(?:[a-zA-Z0-9_]+:)?infNFe\b[^>]*Id=["'](?:NFe)?(\d{44})["']/i);
  const accessKeyFromTag = extractTag(xml, "chNFe").replace(/\D/g, "");
  const accessKey = infMatch?.[1] || (accessKeyFromTag.length === 44 ? accessKeyFromTag : "");

  const ideBlock = extractAllBlocks(xml, "ide")[0] ?? "";
  const emitBlock = extractAllBlocks(xml, "emit")[0] ?? "";
  const icmsTotBlock = extractAllBlocks(xml, "ICMSTot")[0] ?? "";
  const detBlocks = extractAllBlocks(xml, "det");
  const dupBlocks = extractAllBlocks(xml, "dup");

  const invoiceNumber = extractTag(ideBlock, "nNF") || "0";
  const series = extractTag(ideBlock, "serie") || "1";
  const dhEmi = extractTag(ideBlock, "dhEmi") || extractTag(ideBlock, "dEmi");
  const issuedAt = dhEmi ? dhEmi.slice(0, 10) : new Date().toISOString().slice(0, 10);

  const cnpj = extractTag(emitBlock, "CNPJ").replace(/\D/g, "");
  const name = extractTag(emitBlock, "xNome") || extractTag(emitBlock, "xFant") || "Fornecedor NF-e";
  const tradeName = extractTag(emitBlock, "xFant") || name;
  const phone = extractTag(emitBlock, "fone");
  const enderEmit = extractAllBlocks(emitBlock, "enderEmit")[0] ?? "";
  const addressParts = [
    extractTag(enderEmit, "xLgr"),
    extractTag(enderEmit, "nro"),
    extractTag(enderEmit, "xBairro"),
    extractTag(enderEmit, "xMun"),
    extractTag(enderEmit, "UF"),
  ].filter(Boolean);
  const address = addressParts.join(", ");

  const items: ParsedNfeItem[] = detBlocks.map((det, idx) => {
    const prodBlock = extractAllBlocks(det, "prod")[0] ?? det;
    const rawEan = extractTag(prodBlock, "cEAN");
    const ean = rawEan && rawEan.toUpperCase() !== "SEM GTIN" ? rawEan : "";
    const quantity = Math.max(1, Math.round(parseNumber(extractTag(prodBlock, "qCom")) || 1));
    const unitCost = Math.round(parseNumber(extractTag(prodBlock, "vUnCom")) * 100) / 100;
    const totalCost = Math.round((parseNumber(extractTag(prodBlock, "vProd")) || unitCost * quantity) * 100) / 100;
    return {
      index: idx,
      supplierCode: extractTag(prodBlock, "cProd"),
      ean,
      name: extractTag(prodBlock, "xProd") || `Item ${idx + 1}`,
      unit: extractTag(prodBlock, "uCom") || "UN",
      quantity,
      unitCost,
      totalCost,
    };
  }).filter(i => i.quantity > 0);

  if (items.length === 0) {
    throw new Error("A NF-e não contém itens (<det>/<prod>) válidos.");
  }

  const productsValue = Math.round(parseNumber(extractTag(icmsTotBlock, "vProd")) * 100) / 100;
  const freightValue = Math.round(parseNumber(extractTag(icmsTotBlock, "vFrete")) * 100) / 100;
  const discountValue = Math.round(parseNumber(extractTag(icmsTotBlock, "vDesc")) * 100) / 100;
  const invoiceTotal = Math.round((parseNumber(extractTag(icmsTotBlock, "vNF")) || items.reduce((s, i) => s + i.totalCost, 0)) * 100) / 100;

  const bills: ParsedNfeBill[] = dupBlocks.map((dup, idx) => ({
    number: extractTag(dup, "nDup") || String(idx + 1).padStart(3, "0"),
    dueDate: extractTag(dup, "dVenc").slice(0, 10) || issuedAt,
    amount: Math.round(parseNumber(extractTag(dup, "vDup")) * 100) / 100,
  })).filter(b => b.amount > 0);

  const fallbackKey = accessKey || `MANUAL-${cnpj || "00000000000000"}-${series}-${invoiceNumber}`;

  return {
    accessKey: fallbackKey,
    invoiceNumber,
    series,
    issuedAt,
    supplier: { cnpj, name, tradeName, phone, address },
    totals: { productsValue, freightValue, discountValue, invoiceTotal },
    items,
    bills,
  };
}
