import { requireAuth } from "../middlewares/requireAuth";
import { Router, type IRouter } from "express";
import { db, suppliersTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";
import { validDocument } from "../lib/brazilian-document";

const router: IRouter = Router();
const lookupCache = new Map<string, { until: number; data: unknown }>();
const lookupLast = new Map<string, number>();
router.get("/suppliers/cnpj/:cnpj", requireAuth, async (req, res) => {
  const cnpj = String(req.params.cnpj).toUpperCase().replace(/[^0-9A-Z]/g, "");
  if (cnpj.length !== 14 || !validDocument(cnpj)) { res.status(400).json({ error: "CNPJ inválido" }); return; }
  const cached = lookupCache.get(cnpj);
  if (cached && cached.until > Date.now()) { res.json(cached.data); return; }
  if (Date.now() - (lookupLast.get(req.dbUser.id) ?? 0) < 3000) { res.status(429).json({ error: "Aguarde alguns segundos antes de consultar novamente" }); return; }
  if (lookupLast.size > 1000) lookupLast.clear();
  lookupLast.set(req.dbUser.id, Date.now());
  try {
    const response = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${encodeURIComponent(cnpj)}`, { signal: AbortSignal.timeout(8000), redirect: "error" });
    if (!response.ok) {
      res.status(response.status === 404 ? 404 : 503).json({ error: response.status === 404 ? "CNPJ não localizado. Você pode preencher manualmente." : "Consulta indisponível. Preencha manualmente ou tente mais tarde." }); return;
    }
    const raw: unknown = await response.json();
    if (!raw || typeof raw !== "object") { res.status(502).json({ error: "Resposta inválida. Preencha manualmente." }); return; }
    const data = raw as Record<string, unknown>;
    const text = (v: unknown, max: number) => typeof v === "string" ? v.slice(0, max) : "";
    if (!text(data.razao_social, 255)) { res.status(502).json({ error: "Consulta sem razão social. Preencha manualmente." }); return; }
    const result = {
      cnpj, name: text(data.razao_social, 255), tradeName: text(data.nome_fantasia, 255),
      address: [data.logradouro, data.numero, data.complemento, data.bairro, data.cep].filter(v => typeof v === "string" && v).join(", ").slice(0, 1000),
      city: text(data.municipio, 100), state: text(data.uf, 2),
      registrationStatus: text(data.descricao_situacao_cadastral, 100), source: "BrasilAPI / Minha Receita", fetchedAt: new Date().toISOString(),
    };
    if (lookupCache.size >= 100) lookupCache.delete(lookupCache.keys().next().value!);
    lookupCache.set(cnpj, { until: Date.now() + 300000, data: result });
    res.json(result);
  } catch { res.status(503).json({ error: "Não foi possível consultar o CNPJ. O preenchimento manual continua disponível." }); }
});

function fmt(s: typeof suppliersTable.$inferSelect) {
  return {
    id: s.id,
    name: s.name,
    tradeName: s.tradeName, registrationStatus: s.registrationStatus,
    cnpj: s.cnpj,
    email: s.email,
    phone: s.phone,
    contact: s.contact,
    address: s.address,
    city: s.city,
    state: s.state,
    category: s.category,
    paymentTerms: s.paymentTerms,
    website: s.website,
    notes: s.notes,
    active: s.active,
    totalOrders: parseFloat(s.totalOrders),
    lastOrderDate: s.lastOrderDate,
    createdAt: s.createdAt.toISOString(),
  };
}

router.get("/suppliers", requireAuth, async (req, res) => {
  const rows = await db.select().from(suppliersTable)
    .where(eq(suppliersTable.userId, req.dbUser.id))
    .orderBy(desc(suppliersTable.createdAt));
  res.json(rows.map(fmt));
});

router.post("/suppliers", requireAuth, async (req, res) => {
  const { name, cnpj, email, phone, contact, address, city, state, category, paymentTerms, website, notes } = req.body;
  if (!name) { res.status(400).json({ error: "Nome é obrigatório" }); return; }
  if (cnpj && (String(cnpj).replace(/[^0-9A-Z]/gi, "").length !== 14 || !validDocument(String(cnpj)))) { res.status(400).json({ error: "CNPJ inválido" }); return; }
  const [row] = await db.insert(suppliersTable).values({
    userId: req.dbUser.id, name, cnpj: cnpj || null, email: email || null, phone: phone || null,
    tradeName: typeof req.body.tradeName === "string" ? req.body.tradeName.slice(0, 255) : null,
    registrationStatus: typeof req.body.registrationStatus === "string" ? req.body.registrationStatus.slice(0, 100) : null,
    contact: contact || null, address: address || null, city: city || null, state: state || null,
    category: category || null, paymentTerms: paymentTerms || null, website: website || null,
    notes: notes || null,
  }).returning();
  res.status(201).json(fmt(row));
});

router.patch("/suppliers/:id", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const { name, cnpj, email, phone, contact, address, city, state, category, paymentTerms, website, notes, active } = req.body;
  if (cnpj && (String(cnpj).replace(/[^0-9A-Z]/gi, "").length !== 14 || !validDocument(String(cnpj)))) { res.status(400).json({ error: "CNPJ inválido" }); return; }
  const [row] = await db.update(suppliersTable).set({
    name, cnpj: cnpj || null, email: email || null, phone: phone || null,
    tradeName: req.body.tradeName === undefined ? undefined : String(req.body.tradeName).slice(0, 255),
    registrationStatus: req.body.registrationStatus === undefined ? undefined : String(req.body.registrationStatus).slice(0, 100),
    contact: contact || null, address: address || null, city: city || null, state: state || null,
    category: category || null, paymentTerms: paymentTerms || null, website: website || null,
    notes: notes || null, active, updatedAt: new Date(),
  }).where(and(eq(suppliersTable.id, id), eq(suppliersTable.userId, req.dbUser.id))).returning();
  if (!row) { res.status(404).json({ error: "Fornecedor não encontrado" }); return; }
  res.json(fmt(row));
});

router.delete("/suppliers/:id", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  await db.delete(suppliersTable).where(and(eq(suppliersTable.id, id), eq(suppliersTable.userId, req.dbUser.id)));
  res.json({ success: true });
});

export default router;
