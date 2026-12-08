import test from "node:test";
import assert from "node:assert/strict";
import {
  validateEan13CheckDigit,
  isValidScaleBarcode,
  parseScaleBarcode,
  computeEan13CheckDigit,
} from "./scale-barcode";

test("EAN-13 scale barcode check digit and parsing (price & weight, 4 & 5 digits)", () => {
  // 5-digit product code 00123, R$ 14.50 (01450)
  const base5Price = "20012301450";
  // Wait: 1 + 5 + 5 = 11? No: EAN-13 has 12 base digits + 1 check digit!
  // 1 ("2") + 5 ("00123") + 6 ("001450") = 12 digits + 1 check digit = 13 digits
  const raw5PriceBase = "200123001450";
  const raw5Price = raw5PriceBase + computeEan13CheckDigit(raw5PriceBase);
  assert.equal(validateEan13CheckDigit(raw5Price), true);
  assert.equal(isValidScaleBarcode(raw5Price), true);

  const parsed5Price = parseScaleBarcode(raw5Price, { codeDigits: 5, mode: "price" });
  assert.ok(parsed5Price);
  assert.equal(parsed5Price.productCode, "00123");
  assert.equal(parsed5Price.normalizedCode, "123");
  assert.equal(parsed5Price.valueInReais, 14.5);
  assert.equal(parsed5Price.weightKg, null);

  // 4-digit product code 0042, 0.750 kg (0000750 -> 7 digits? 1 + 4 + 7 = 12)
  const raw4WeightBase = "200420000750";
  const raw4Weight = raw4WeightBase + computeEan13CheckDigit(raw4WeightBase);
  const parsed4Weight = parseScaleBarcode(raw4Weight, { codeDigits: 4, mode: "weight" });
  assert.ok(parsed4Weight);
  assert.equal(parsed4Weight.productCode, "0042");
  assert.equal(parsed4Weight.normalizedCode, "42");
  assert.equal(parsed4Weight.weightKg, 0.75);
  assert.equal(parsed4Weight.valueInReais, null);

  // Invalid check digit must be rejected
  const wrongDigit = raw5Price.slice(0, 12) + String((Number(raw5Price[12]) + 1) % 10);
  assert.equal(isValidScaleBarcode(wrongDigit), false);
  assert.equal(parseScaleBarcode(wrongDigit, { codeDigits: 5, mode: "price" }), null);

  // Non-scale EAN-13 (starts with 789) must not parse as scale barcode
  const regularBase = "789123456789";
  const regularEan = regularBase + computeEan13CheckDigit(regularBase);
  assert.equal(isValidScaleBarcode(regularEan), false);
  assert.equal(parseScaleBarcode(regularEan, { codeDigits: 5, mode: "price" }), null);
});
