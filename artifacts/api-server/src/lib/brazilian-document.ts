export function validDocument(value: string) {
  const digits = value.toUpperCase().replace(/[^0-9A-Z]/g, "");
  if (!/^\d{11}$|^[0-9A-Z]{12}\d{2}$/.test(digits) || /^(\d)\1+$/.test(digits)) return false;
  const cpf = digits.length === 11;
  const base = cpf ? 9 : 12;
  for (let step = 0; step < 2; step++) {
    let sum = 0;
    for (let i = 0; i < base + step; i++) {
      const weight = cpf ? base + step + 1 - i : ((base + step - 1 - i) % 8) + 2;
      sum += (digits.charCodeAt(i) - 48) * weight;
    }
    const remainder = sum % 11, expected = remainder < 2 ? 0 : 11 - remainder;
    if (Number(digits[base + step]) !== expected) return false;
  }
  return true;
}
