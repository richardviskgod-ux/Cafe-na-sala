import { Router, type IRouter } from "express";
import {
  db,
  productsTable,
  suppliersTable,
  stockMovementsTable,
  priceHistoryTable,
  billsTable,
  auditLogsTable,
  nfeImportsTable,
} from "@workspace/db";
import { and, desc, eq } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import { parseNfeXml } from "../lib/nfe-xml";

const router: IRouter = Router();

function normalizeStr(s: string | null | undefined): string {
  return (s || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
}

router.get("/nfe/imports", requireAuth, async (req, res) => {
  const rows = await db
    .select()
    .from(nfeImportsTable)
    .where(eq(nfeImportsTable.userId, req.dbUser.id))
    .orderBy(desc(nfeImportsTable.createdAt))
    .limit(50);

  res.json(rows.map((r) => ({
    id: r.id,
    accessKey: r.accessKey,
    invoiceNumber: r.invoiceNumber,
    series: r.series,
    supplierName: r.supplierName,
    supplierCnpj: r.supplierCnpj,
    totalValue: parseFloat(r.totalValue || "0"),
    itemsCount: r.itemsCount,
    billsCreated: r.billsCreated,
    createdAt: r.createdAt.toISOString(),
  })));
});

router.post("/nfe/preview", requireAuth, async (req, res) => {
  const xml = typeof req.body?.xml === "string" ? req.body.xml : "";
  if (!xml.trim()) {
    res.status(400).json({ error: "Envie o conteúdo do arquivo XML da NF-e." });
    return;
  }

  let parsed;
  try {
    parsed = parseNfeXml(xml);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || "Não foi possível ler o XML da NF-e." });
    return;
  }

  const [existingImport] = await db
    .select()
    .from(nfeImportsTable)
    .where(and(
      eq(nfeImportsTable.userId, req.dbUser.id),
      eq(nfeImportsTable.accessKey, parsed.accessKey),
    ))
    .limit(1);

  const [suppliers, products] = await Promise.all([
    db.select().from(suppliersTable).where(eq(suppliersTable.userId, req.dbUser.id)),
    db.select().from(productsTable).where(eq(productsTable.userId, req.dbUser.id)),
  ]);

  const supplierCnpjDigits = parsed.supplier.cnpj.replace(/\D/g, "");
  const matchedSupplier = supplierCnpjDigits
    ? suppliers.find((s) => (s.cnpj || "").replace(/\D/g, "") === supplierCnpjDigits)
    : undefined;

  const suggestedItems = parsed.items.map((item) => {
    const eanNorm = normalizeStr(item.ean);
    const codeNorm = normalizeStr(item.supplierCode);
    const nameNorm = normalizeStr(item.name);

    const matched = products.find((p) => {
      const skuNorm = normalizeStr(p.sku);
      if (eanNorm && skuNorm && skuNorm === eanNorm) return true;
      if (codeNorm && skuNorm && skuNorm === codeNorm) return true;
      if (nameNorm && normalizeStr(p.name) === nameNorm) return true;
      return false;
    });

    const suggestedSalePrice = Math.round(item.unitCost * 1.4 * 100) / 100;

    return {
      ...item,
      matchedProductId: matched?.id ?? null,
      matchedProductName: matched?.name ?? null,
      matchedCurrentStock: matched?.stock ?? null,
      matchedCurrentCost: matched?.costPrice ? parseFloat(matched.costPrice) : null,
      matchedCurrentPrice: matched ? parseFloat(matched.price) : null,
      suggestedSalePrice,
    };
  });

  res.json({
    ...parsed,
    alreadyImported: Boolean(existingImport),
    importedAt: existingImport?.createdAt.toISOString() ?? null,
    matchedSupplier: matchedSupplier
      ? { id: matchedSupplier.id, name: matchedSupplier.name, cnpj: matchedSupplier.cnpj }
      : null,
    items: suggestedItems,
  });
});

interface ImportItemPayload {
  action: "match" | "create" | "ignore";
  productId?: number | null;
  name: string;
  sku?: string;
  quantity: number;
  unitCost: number;
  salePrice?: number;
  category?: string;
}

router.post("/nfe/import", requireAuth, async (req, res) => {
  const {
    accessKey,
    invoiceNumber,
    series,
    issuedAt,
    supplier,
    totalValue,
    items,
    createBills,
    bills,
  } = req.body as {
    accessKey?: string;
    invoiceNumber?: string;
    series?: string;
    issuedAt?: string;
    supplier?: { cnpj?: string; name?: string; tradeName?: string; phone?: string; address?: string };
    totalValue?: number;
    items?: ImportItemPayload[];
    createBills?: boolean;
    bills?: Array<{ number?: string; dueDate?: string; amount?: number }>;
  };

  if (!accessKey || !invoiceNumber || !Array.isArray(items) || items.length === 0) {
    res.status(400).json({ error: "Dados da NF-e incompletos para importação." });
    return;
  }

  const actionableItems = items.filter((i) => i.action !== "ignore");
  if (actionableItems.length === 0) {
    res.status(400).json({ error: "Selecione pelo menos um item para atualizar ou cadastrar." });
    return;
  }

  try {
    const result = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(nfeImportsTable)
        .where(and(
          eq(nfeImportsTable.userId, req.dbUser.id),
          eq(nfeImportsTable.accessKey, accessKey),
        ))
        .limit(1);

      if (existing) {
        throw Object.assign(new Error("Esta NF-e já foi importada anteriormente nesta conta."), { status: 409 });
      }

      const supplierName = (supplier?.tradeName || supplier?.name || "Fornecedor NF-e").trim();
      const supplierCnpj = (supplier?.cnpj || "").replace(/\D/g, "");

      let supplierId: number | null = null;
      let supplierCreated = false;
      if (supplierCnpj) {
        const allSuppliers = await tx
          .select()
          .from(suppliersTable)
          .where(eq(suppliersTable.userId, req.dbUser.id));
        const foundSupplier = allSuppliers.find((s) => (s.cnpj || "").replace(/\D/g, "") === supplierCnpj);
        if (foundSupplier) {
          supplierId = foundSupplier.id;
          const prevOrders = parseFloat(foundSupplier.totalOrders || "0");
          const nextOrders = prevOrders + (Number(totalValue) || 0);
          await tx
            .update(suppliersTable)
            .set({
              totalOrders: nextOrders.toFixed(2),
              lastOrderDate: (issuedAt || new Date().toISOString().slice(0, 10)).slice(0, 10),
              updatedAt: new Date(),
            })
            .where(eq(suppliersTable.id, foundSupplier.id));
        } else {
          const [createdSupplier] = await tx
            .insert(suppliersTable)
            .values({
              userId: req.dbUser.id,
              name: supplier?.name || supplierName,
              tradeName: supplier?.tradeName || supplierName,
              cnpj: supplierCnpj,
              phone: supplier?.phone || null,
              address: supplier?.address || null,
              category: "Fornecedor NF-e",
              totalOrders: (Number(totalValue) || 0).toFixed(2),
              lastOrderDate: (issuedAt || new Date().toISOString().slice(0, 10)).slice(0, 10),
            })
            .returning();
          supplierId = createdSupplier.id;
          supplierCreated = true;
        }
      }

      let updatedProducts = 0;
      let createdProducts = 0;

      for (const item of actionableItems) {
        const qty = Math.max(1, Math.round(Number(item.quantity) || 0));
        const unitCost = Math.max(0, Math.round((Number(item.unitCost) || 0) * 100) / 100);

        if (item.action === "match" && item.productId) {
          const [prod] = await tx
            .select()
            .from(productsTable)
            .where(and(
              eq(productsTable.id, item.productId),
              eq(productsTable.userId, req.dbUser.id),
            ))
            .for("update");

          if (!prod) {
            throw Object.assign(new Error(`Produto #${item.productId} não encontrado para o item "${item.name}".`), { status: 404 });
          }

          const previousStock = prod.stock;
          const newStock = previousStock + qty;
          const oldCost = prod.costPrice ? parseFloat(prod.costPrice) : null;
          const oldPrice = parseFloat(prod.price);
          const nextPrice = item.salePrice && item.salePrice > 0 ? Math.round(item.salePrice * 100) / 100 : oldPrice;

          await tx
            .update(productsTable)
            .set({
              stock: newStock,
              costPrice: unitCost.toFixed(2),
              price: nextPrice.toFixed(2),
            })
            .where(eq(productsTable.id, prod.id));

          await tx.insert(stockMovementsTable).values({
            userId: req.dbUser.id,
            productId: prod.id,
            productName: prod.name,
            type: "in",
            quantity: qty,
            previousStock,
            newStock,
            costPrice: unitCost.toFixed(2),
            note: `Entrada NF-e #${invoiceNumber} (${supplierName})`,
          });

          if (oldCost !== unitCost || oldPrice !== nextPrice) {
            await tx.insert(priceHistoryTable).values({
              userId: req.dbUser.id,
              productId: prod.id,
              productName: prod.name,
              oldPrice: oldPrice.toFixed(2),
              newPrice: nextPrice.toFixed(2),
              oldCost: oldCost !== null ? oldCost.toFixed(2) : null,
              newCost: unitCost.toFixed(2),
              reason: `Entrada NF-e #${invoiceNumber}`,
            });
          }

          updatedProducts += 1;
        } else if (item.action === "create") {
          const salePrice = item.salePrice && item.salePrice > 0
            ? Math.round(item.salePrice * 100) / 100
            : Math.round(unitCost * 1.4 * 100) / 100;

          const [createdProd] = await tx
            .insert(productsTable)
            .values({
              userId: req.dbUser.id,
              name: item.name.trim(),
              sku: item.sku?.trim() || null,
              category: item.category?.trim() || "Entrada NF-e",
              costPrice: unitCost.toFixed(2),
              price: salePrice.toFixed(2),
              stock: qty,
              minStock: 5,
            })
            .returning();

          await tx.insert(stockMovementsTable).values({
            userId: req.dbUser.id,
            productId: createdProd.id,
            productName: createdProd.name,
            type: "in",
            quantity: qty,
            previousStock: 0,
            newStock: qty,
            costPrice: unitCost.toFixed(2),
            note: `Cadastro via NF-e #${invoiceNumber} (${supplierName})`,
          });

          createdProducts += 1;
        }
      }

      let billsCreated = 0;
      if (createBills) {
        const billsToInsert = Array.isArray(bills) && bills.length > 0
          ? bills.filter((b) => Number(b.amount) > 0)
          : [{
              number: "001",
              dueDate: issuedAt || new Date().toISOString().slice(0, 10),
              amount: Number(totalValue) || 0,
            }].filter((b) => b.amount > 0);

        for (let idx = 0; idx < billsToInsert.length; idx++) {
          const b = billsToInsert[idx];
          const due = b.dueDate ? new Date(`${b.dueDate.slice(0, 10)}T12:00:00Z`) : new Date();
          await tx.insert(billsTable).values({
            userId: req.dbUser.id,
            type: "payable",
            description: `NF-e #${invoiceNumber} — ${supplierName}${billsToInsert.length > 1 ? ` (Parc. ${idx + 1}/${billsToInsert.length})` : ""}`,
            amount: Number(b.amount).toFixed(2),
            dueDate: Number.isNaN(due.getTime()) ? new Date() : due,
            category: "Compras NF-e",
            notes: `Chave NF-e: ${accessKey}`,
          });
          billsCreated += 1;
        }
      }

      const [importRecord] = await tx
        .insert(nfeImportsTable)
        .values({
          userId: req.dbUser.id,
          accessKey,
          invoiceNumber,
          series: series || "1",
          supplierName,
          supplierCnpj,
          totalValue: (Number(totalValue) || 0).toFixed(2),
          itemsCount: updatedProducts + createdProducts,
          billsCreated,
        })
        .returning();

      await tx.insert(auditLogsTable).values({
        userId: req.dbUser.id,
        action: "IMPORT_NFE",
        entity: "nfe",
        entityId: String(importRecord.id),
        description: `NF-e #${invoiceNumber} (${supplierName}): ${updatedProducts} atualizados, ${createdProducts} criados, ${billsCreated} contas a pagar.`,
      });

      return {
        id: importRecord.id,
        supplierId,
        supplierCreated,
        updatedProducts,
        createdProducts,
        billsCreated,
      };
    });

    res.status(201).json(result);
  } catch (err: any) {
    const status = err?.status || 500;
    res.status(status).json({ error: err?.message || "Erro ao importar NF-e." });
  }
});

export default router;
