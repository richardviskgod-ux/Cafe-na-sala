type Bill = { amount: number; type: string; paidAt?: string | null; overdue: boolean; dueDate: string };
export function sumBills(rows: readonly Pick<Bill, "amount">[]) {
  return rows.reduce((total, bill) => total + Math.round(bill.amount * 100), 0) / 100;
}
export function billPeriodDate(date: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date(date));
  return ["year", "month", "day"].map(type => parts.find(part => part.type === type)!.value).join("-");
}
export function billSummary(rows: readonly Bill[]) {
  const payable = rows.filter(b => b.type === "payable");
  return {
    payable: sumBills(payable.filter(b => !b.paidAt)),
    receivable: sumBills(rows.filter(b => b.type === "receivable" && !b.paidAt)),
    overdue: sumBills(payable.filter(b => b.overdue && !b.paidAt)),
    pending: sumBills(payable.filter(b => !b.overdue && !b.paidAt)),
    paid: sumBills(payable.filter(b => !!b.paidAt)),
  };
}
