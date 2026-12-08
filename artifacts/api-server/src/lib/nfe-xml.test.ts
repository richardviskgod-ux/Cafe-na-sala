import test from "node:test";
import assert from "node:assert/strict";
import { parseNfeXml } from "./nfe-xml";

const SAMPLE_NFE = `<?xml version="1.0" encoding="UTF-8"?>
<nfeProc versao="4.00" xmlns="http://www.portalfiscal.inf.br/nfe">
  <NFe>
    <infNFe Id="NFe35261012345678000195550010000001231000000123" versao="4.00">
      <ide>
        <nNF>123</nNF>
        <serie>1</serie>
        <dhEmi>2026-10-23T10:30:00-03:00</dhEmi>
      </ide>
      <emit>
        <CNPJ>12345678000195</CNPJ>
        <xNome>DISTRIBUIDORA AUTO PECAS BRASIL LTDA</xNome>
        <xFant>Auto Pecas Brasil</xFant>
        <enderEmit>
          <xLgr>Av Paulista</xLgr>
          <nro>1000</nro>
          <xBairro>Bela Vista</xBairro>
          <xMun>Sao Paulo</xMun>
          <UF>SP</UF>
        </enderEmit>
        <fone>1133334444</fone>
      </emit>
      <det nItem="1">
        <prod>
          <cProd>FIL-001</cProd>
          <cEAN>7891234567895</cEAN>
          <xProd>Filtro de Oleo Motor 1.0</xProd>
          <uCom>UN</uCom>
          <qCom>10.0000</qCom>
          <vUnCom>22.50</vUnCom>
          <vProd>225.00</vProd>
        </prod>
      </det>
      <det nItem="2">
        <prod>
          <cProd>PAS-002</cProd>
          <cEAN>SEM GTIN</cEAN>
          <xProd>Pastilha de Freio Dianteira</xProd>
          <uCom>JG</uCom>
          <qCom>4.0000</qCom>
          <vUnCom>85.00</vUnCom>
          <vProd>340.00</vProd>
        </prod>
      </det>
      <total>
        <ICMSTot>
          <vProd>565.00</vProd>
          <vFrete>25.00</vFrete>
          <vDesc>10.00</vDesc>
          <vNF>580.00</vNF>
        </ICMSTot>
      </total>
      <cobr>
        <dup>
          <nDup>001</nDup>
          <dVenc>2026-11-23</dVenc>
          <vDup>290.00</vDup>
        </dup>
        <dup>
          <nDup>002</nDup>
          <dVenc>2026-12-23</dVenc>
          <vDup>290.00</vDup>
        </dup>
      </cobr>
    </infNFe>
  </NFe>
</nfeProc>`;

test("parseNfeXml extracts accessKey, supplier, items, totals and duplicates", () => {
  const parsed = parseNfeXml(SAMPLE_NFE);
  assert.equal(parsed.accessKey, "35261012345678000195550010000001231000000123");
  assert.equal(parsed.invoiceNumber, "123");
  assert.equal(parsed.series, "1");
  assert.equal(parsed.issuedAt, "2026-10-23");
  assert.equal(parsed.supplier.cnpj, "12345678000195");
  assert.equal(parsed.supplier.tradeName, "Auto Pecas Brasil");
  assert.equal(parsed.items.length, 2);
  assert.equal(parsed.items[0].ean, "7891234567895");
  assert.equal(parsed.items[0].quantity, 10);
  assert.equal(parsed.items[0].unitCost, 22.5);
  assert.equal(parsed.items[1].ean, "");
  assert.equal(parsed.totals.invoiceTotal, 580);
  assert.equal(parsed.bills.length, 2);
  assert.equal(parsed.bills[0].dueDate, "2026-11-23");
  assert.equal(parsed.bills[1].amount, 290);
});

test("parseNfeXml rejects invalid XML", () => {
  assert.throws(() => parseNfeXml("<foo>bar</foo>"), /NF-e/);
});
