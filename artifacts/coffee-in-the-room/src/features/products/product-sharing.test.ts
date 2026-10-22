import assert from "node:assert/strict";
import { test } from "node:test";
import { publicProductShare, productShareText } from "./product-sharing";
import { billSummary, billPeriodDate, sumBills } from "../bills/summary";

test("compartilhamento usa apenas os quatro campos autorizados, sem registro completo", () => {
  const privateRecord = {
    name: "Produto de nome longo com modelo", price: 19.95, model: "Modelo X", imageUrl: "/objects/foto",
    costPrice: 9.71, stock: 817, margin: 42, supplier: "FORNECEDOR_PRIVADO",
    serialNumber: "SERIE_PRIVADA", client: "CLIENTE_PRIVADO", sales: [{ private: true }],
  };
  const dto = publicProductShare(privateRecord);
  assert.deepEqual(Object.keys(dto).sort(), ["model", "name", "photo", "price"]);
  const text = productShareText(dto);
  assert.ok(text.includes("Modelo: Modelo X") && text.includes("19,95"));
  for (const secret of ["9.71", "817", "42", "FORNECEDOR_PRIVADO", "SERIE_PRIVADA", "CLIENTE_PRIVADO", "/objects/"]) assert.ok(!text.includes(secret));
});
test("sem foto e sem modelo, não inventa dados e conserva centavos", () => {
  const dto = publicProductShare({ name: "Produto sem modelo", price: 0.01 });
  assert.equal(dto.photo, null);
  assert.equal(dto.model, null);
  assert.ok(!productShareText(dto).includes("Modelo:"));
  assert.ok(productShareText(dto).includes("0,01"));
  assert.throws(() => publicProductShare({ name: "Inválido", price: Number.NaN }));
});
test("totais em centavos distinguem pendente, vencido, recebido e pago", () => {
  const row = { amount: 0.1, type: "payable", paidAt: null, overdue: false, dueDate: "2026-10-22T12:00:00Z" };
  const summary = billSummary([
    row, { ...row, amount: 0.2 }, { ...row, amount: 4, overdue: true },
    { ...row, amount: 8, overdue: true, paidAt: "2026-10-22T13:00:00Z" },
    { ...row, type: "receivable", amount: 16, overdue: true },
  ]);
  assert.deepEqual(summary, { payable: 4.3, pending: 0.3, overdue: 4, paid: 8, receivable: 16 });
  assert.equal(sumBills([{ amount: 0.1 }, { amount: 0.2 }]), 0.3);
  assert.equal(billPeriodDate("2026-10-22T01:00:00Z"), "2026-10-21");
});
