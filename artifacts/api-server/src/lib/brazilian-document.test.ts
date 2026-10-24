import { test } from "node:test";
import assert from "node:assert/strict";
import { validDocument } from "./brazilian-document";

test("CPF and CNPJ validate real check digits, formatting and reject repeats", () => {
  for (const value of ["529.982.247-25", "19.131.243/0001-97", "12.ABC.345/01DE-35"]) assert.equal(validDocument(value), true, value);
  for (const value of ["00000000000", "11111111111", "19131243000198", "123", "", "12ABC34501DE34"]) assert.equal(validDocument(value), false, value);
});
