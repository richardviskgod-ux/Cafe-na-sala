// Calendar dates, not elapsed hours. All existing business dates use Brazil.
export const BILL_TIME_ZONE = "America/Sao_Paulo";
const formatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: BILL_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit",
});
export function billDateKey(date: Date): string {
  const parts = formatter.formatToParts(date);
  return ["year", "month", "day"].map(type => parts.find(p => p.type === type)!.value).join("-");
}
export function billIsOverdue(due: Date, paid: Date | null, now = new Date()): boolean {
  return !paid && billDateKey(due) < billDateKey(now);
}
