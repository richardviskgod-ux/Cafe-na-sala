export type ScaleBarcodeMode = "price" | "weight";
export type ScaleCodeDigits = 4 | 5;

export interface ScaleBarcodeConfig {
  codeDigits: ScaleCodeDigits;
  mode: ScaleBarcodeMode;
}

export interface ParsedScaleBarcode {
  raw: string;
  productCode: string;
  normalizedCode: string;
  mode: ScaleBarcodeMode;
  valueInReais: number | null;
  weightKg: number | null;
}

export function validateEan13CheckDigit(code: string): boolean {
  if (!/^\d{13}$/.test(code)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const digit = code.charCodeAt(i) - 48;
    sum += i % 2 === 0 ? digit : digit * 3;
  }
  const expected = (10 - (sum % 10)) % 10;
  return expected === code.charCodeAt(12) - 48;
}

export function computeEan13CheckDigit(first12: string): string {
  if (!/^\d{12}$/.test(first12)) {
    throw new Error("EAN-13 base precisa ter exatamente 12 dígitos");
  }
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const digit = first12.charCodeAt(i) - 48;
    sum += i % 2 === 0 ? digit : digit * 3;
  }
  return String((10 - (sum % 10)) % 10);
}

/**
 * Interpreta etiquetas EAN-13 de balança (padrão brasileiro iniciando com "2"):
 * - 4 dígitos de código: 2 + CCCC + VVVVVV/PPPPPP + D
 * - 5 dígitos de código: 2 + CCCCC + VVVVV/PPPPP + D
 * Em modo "price", o valor é lido em centavos (/ 100).
 * Em modo "weight", o peso é lido em gramas (/ 1000).
 */
export function parseScaleBarcode(
  rawInput: string,
  config: ScaleBarcodeConfig
): ParsedScaleBarcode | null {
  const raw = rawInput.trim();
  if (!/^2\d{12}$/.test(raw)) return null;
  if (!validateEan13CheckDigit(raw)) return null;

  const codeLen = config.codeDigits === 4 ? 4 : 5;
  const productCode = raw.slice(1, 1 + codeLen);
  const normalizedCode = productCode.replace(/^0+/, "") || "0";
  const payload = raw.slice(1 + codeLen, 12);
  const numericPayload = Number(payload);
  if (!Number.isFinite(numericPayload) || numericPayload <= 0) return null;

  if (config.mode === "weight") {
    return {
      raw,
      productCode,
      normalizedCode,
      mode: "weight",
      valueInReais: null,
      weightKg: numericPayload / 1000,
    };
  }

  return {
    raw,
    productCode,
    normalizedCode,
    mode: "price",
    valueInReais: numericPayload / 100,
    weightKg: null,
  };
}
