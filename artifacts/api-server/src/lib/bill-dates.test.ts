import { test } from "node:test";
import assert from "node:assert/strict";
import { billDateKey, billIsOverdue } from "./bill-dates";

test("conta de hoje não vence por horário; somente no próximo dia local", () => {
  const due = new Date("2026-10-22T12:00:00Z");
  assert.equal(billIsOverdue(due, null, new Date("2026-10-23T02:59:59Z")), false);
  assert.equal(billIsOverdue(due, null, new Date("2026-10-23T03:00:00Z")), true);
});
test("pagamentos excluem conta vencida e datas respeitam São Paulo", () => {
  const due = new Date("2026-10-21T12:00:00Z");
  const now = new Date("2026-10-22T12:00:00Z");
  assert.equal(billIsOverdue(due, now, now), false);
  assert.equal(billIsOverdue(due, null, now), true);
  assert.equal(billDateKey(new Date("2026-10-22T01:00:00Z")), "2026-10-21");
});
