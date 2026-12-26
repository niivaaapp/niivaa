// lib/association/fiscal-year.ts
export const DEFAULT_BACKFILL_YEARS = [2566, 2567, 2568, 2569] as const;

export function getThaiFiscalYearBE(isoDate: string): number {
  const [y, m] = isoDate.split('-').map(Number);
  const yearBE = y + 543;
  return m >= 10 ? yearBE + 1 : yearBE;
}

export function getFiscalYearRangeISO(fiscalYearBE: number): {
  startISO: string;
  endISO: string;
} {
  const endYearCE = fiscalYearBE - 543;
  return {
    startISO: `${endYearCE - 1}-10-01`,
    endISO: `${endYearCE}-09-30`,
  };
}

export function isDateInFiscalYear(isoDate: string, fiscalYearBE: number): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return false;
  const { startISO, endISO } = getFiscalYearRangeISO(fiscalYearBE);
  return isoDate >= startISO && isoDate <= endISO;
}

export function formatFiscalYearLabel(fyBE: number): string {
  return `ปีบัญชี ${fyBE} (1 ต.ค. ${fyBE - 1} – 30 ก.ย. ${fyBE})`;
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}