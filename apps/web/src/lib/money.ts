// Prices are stored in the currency the clinic chose (USD or KRW), so the
// amount alone is never enough to print one.
export function formatMoney(value: number, currency?: string | null): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency || "USD",
    maximumFractionDigits: 0,
  }).format(value);
}

export type MoneyTotals = Record<string, number>;

// One total per currency — dollars and won can't be added together
export function formatTotals(totals: MoneyTotals): string {
  const parts = Object.entries(totals).map(([currency, value]) => formatMoney(value, currency));
  return parts.length ? parts.join(" + ") : formatMoney(0);
}
