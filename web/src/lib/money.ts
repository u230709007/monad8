// App amounts are integers in micro-MON (6 decimals). The chain uses wei (18 decimals).
export const CURRENCY = "MON";
export const DECIMALS = 6;
export const UNIT = 1_000_000;
export const MIN_WITHDRAWAL = 100_000; // 0.10 MON
const WEI_PER_MICRO = 10n ** 12n;

export function formatMon(micro: number | bigint, digits = 2): string {
  const n = Number(micro) / UNIT;
  return n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: Math.max(digits, 2) });
}

/** "12.5" -> 12500000. Returns null for invalid input. */
export function parseMon(input: string): number | null {
  const s = input.trim().replace(/,/g, "");
  if (!/^\d+(\.\d{0,6})?$/.test(s)) return null;
  const [whole, frac = ""] = s.split(".");
  return Number(whole) * UNIT + Number(frac.padEnd(DECIMALS, "0"));
}

export function toWei(micro: number | bigint): bigint {
  return BigInt(micro) * WEI_PER_MICRO;
}

export function fromWei(wei: bigint): number {
  return Number(wei / WEI_PER_MICRO);
}

/** Pay for `seconds` of work at `hourlyRate` (micro-MON per hour). */
export function payFor(hourlyRate: number, seconds: number): number {
  return Math.floor((hourlyRate * seconds) / 3600);
}

export function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `${m}m ${String(s).padStart(2, "0")}s` : `${s}s`;
}

export function shortAddress(a: string | null | undefined): string {
  if (!a) return "—";
  return `${a.slice(0, 6)}…${a.slice(-4)}`;
}
