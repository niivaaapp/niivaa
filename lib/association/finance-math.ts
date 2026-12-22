// lib/association/finance-math.ts

/** ปัดทศนิยม 2 ตำแหน่งด้วย integer satang math ลด Floating-point error */
export function round2(value: number | string): number {
  const num = typeof value === 'string' ? Number(value) : value;
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Math.sign(num) * Number.EPSILON) * 100) / 100;
}

/** คำนวณรวมเป็นหน่วยสตางค์ (ปลอดภัยสำหรับยอดรวมหลายบรรทัดในงบ/สมุดเงินสด) */
export function sumAmounts(values: Array<number | string>): number {
  const totalSatang = values.reduce<number>(
    (acc, v) => acc + Math.round((Number(v) || 0) * 100),
    0
  );
  return totalSatang / 100;
}

/** วันที่ปัจจุบันโซนเวลา Asia/Bangkok รูปแบบ YYYY-MM-DD */
export function getBangkokDateISO(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/** ปี พ.ศ. จากวันที่ ISO (รองรับปีงบเริ่มเดือน ต.ค. หาก fiscalStartMonth = 10) */
export function getFiscalYearBE(dateISO: string, fiscalStartMonth: 1 | 10 = 1): number {
  const [y, m] = dateISO.split('-').map(Number);
  const ceYear = fiscalStartMonth === 10 && m >= 10 ? y + 1 : y;
  return ceYear + 543;
}

/** ป้องกัน pattern พิเศษ (% _ \) ก่อนส่งเข้า Supabase .ilike() */
export function escapeIlikePattern(raw: string): string {
  return raw.trim().replace(/[\\%_]/g, '\\$&');
}

/** แปลงเลขอารบิก ↔ เลขไทย สำหรับงานพิมพ์ TH Sarabun IT๙ / PDF */
const THAI_DIGITS = ['๐', '๑', '๒', '๓', '๔', '๕', '๖', '๗', '๘', '๙'];
export function formatDigits(input: string | number, mode: 'ARABIC' | 'THAI'): string {
  const s = String(input);
  return mode === 'THAI' ? s.replace(/\d/g, (d) => THAI_DIGITS[Number(d)]) : s;
}