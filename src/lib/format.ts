/** Formatting helpers for money and dates. Vietnamese locale, whole dong. */

const vnd = new Intl.NumberFormat('vi-VN');

/** 1250000 → "1.250.000 ₫". */
export function formatVnd(amount: number): string {
  return `${vnd.format(Math.round(amount))} ₫`;
}

/** Same number without the symbol, for inputs and tight columns. */
export function formatAmount(amount: number): string {
  return vnd.format(Math.round(amount));
}

/**
 * Reads what someone typed into a money field: keeps digits only, so "1.250.000",
 * "1 250 000" and "1250000" all mean the same. Returns 0 for an empty field.
 */
export function parseAmount(input: string): number {
  const digits = input.replace(/\D/g, '');
  if (!digits) return 0;
  // Beyond this a VND amount is a typo, and bigint columns have limits.
  return Math.min(Number(digits), Number.MAX_SAFE_INTEGER);
}

/** 'YYYY-MM-DD' → 'dd/MM'. Invalid input is passed through unchanged. */
export function shortDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[3]}/${m[2]}` : iso;
}

/** 'YYYY-MM-DD' → 'dd/MM/yyyy'. */
export function longDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

/** Today in the device's own calendar, as 'YYYY-MM-DD'. */
export function todayIso(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
