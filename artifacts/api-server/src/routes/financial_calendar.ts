import { Router } from "express";
import { db, billsTable, cashFlowTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import { billDateKey as businessDateKey } from "../lib/bill-dates";

const router = Router();
router.get("/financial-calendar", requireAuth, async (req, res) => {
  const events = await db.transaction(async tx => {
    const bills = await tx.select().from(billsTable).where(eq(billsTable.userId, req.dbUser.id));
    const cash = await tx.select().from(cashFlowTable).where(eq(cashFlowTable.userId, req.dbUser.id));
    const currency = (n: string) => Number(n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
    return [
      ...bills.map(b => ({
        id: `bill:${b.id}`, date: businessDateKey(b.dueDate),
        label: `#${b.id} · ${b.description} · ${currency(b.amount)}`,
        type: b.type === "payable" ? "payable" : "receivable", done: !!b.paidAt,
        detail: `${b.type === "payable" ? "Conta a pagar" : "Conta a receber"} · ${b.paidAt ? `Baixada em ${businessDateKey(b.paidAt)}` : "Em aberto"}${b.clientName ? ` · ${b.clientName}` : ""}${b.notes ? ` · ${b.notes}` : ""}`,
        href: `/contas?billId=${b.id}`,
      })),
      ...cash.map(c => ({
        id: `cash:${c.id}`, date: businessDateKey(c.date),
        label: `#${c.id} · ${c.description} · ${currency(c.amount)}`,
        type: c.type === "income" ? "income" : "expense", done: true,
        detail: `${c.type === "income" ? "Recebimento" : "Pagamento"} · ${c.paymentMethod} · ${c.date.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}`,
        href: `/fluxo-caixa?entryId=${c.id}`,
      })),
    ];
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
  res.json(events);
});
export default router;
