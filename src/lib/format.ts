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

/** For a box too narrow for every digit: 1250000 → "1,25tr", 450000 → "450k". */
export function formatVndShort(amount: number): string {
  const thousands = Math.round(amount / 1000);
  if (Math.abs(amount) < 1000) return formatVnd(amount);
  if (Math.abs(thousands) < 1000) return `${thousands}k`;
  return `${(thousands / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 2 })}tr`;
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

/**
 * A moment's date in the device's own calendar, as 'YYYY-MM-DD'.
 *
 * Not `toISOString().slice(0, 10)`: that is the UTC date, which in Vietnam is
 * still yesterday until 7 in the morning.
 */
export function localIso(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Today in the device's own calendar, as 'YYYY-MM-DD'. */
export function todayIso(): string {
  return localIso(new Date());
}

/**
 * Every date from `start` to `end`, both included, up to `max` days. Counted in
 * UTC from start to finish, so the device's timezone never shifts a day. Empty
 * when either date is invalid or the range runs backwards.
 */
export function datesBetween(start: string, end: string, max: number): string[] {
  const first = Date.parse(`${start}T00:00:00Z`);
  const last = Date.parse(`${end}T00:00:00Z`);
  if (Number.isNaN(first) || Number.isNaN(last)) return [];
  const out: string[] = [];
  for (let t = first; t <= last && out.length < max; t += 86_400_000) {
    out.push(new Date(t).toISOString().slice(0, 10));
  }
  return out;
}

/**
 * "12/06/2026" for one day, "12 – 14/06/2026" for a range.
 *
 * Built from the other helpers here rather than from a Date, for the same
 * reason they are: parsing 'YYYY-MM-DD' into a Date drags the device's timezone
 * into a value that has none, and a trip can start a day early in the evening.
 */
export function formatDateRange(start: string, end: string): string {
  const full = longDate(end);
  return start === end ? full : `${shortDate(start)} – ${full}`;
}
