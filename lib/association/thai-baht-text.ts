// lib/association/thai-baht-text.ts
export type DigitMode = 'ARABIC' | 'THAI';

const THAI_NUMERALS = ['๐', '๑', '๒', '๓', '๔', '๕', '๖', '๗', '๘', '๙'];
const THAI_DIGIT_WORDS = [
  'ศูนย์',
  'หนึ่ง',
  'สอง',
  'สาม',
  'สี่',
  'ห้า',
  'หก',
  'เจ็ด',
  'แปด',
  'เก้า',
];
const THAI_POS_WORDS = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน'];
const THAI_MONTHS_FULL = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
];

export function toThaiDigits(value: string | number): string {
  return String(value).replace(/\d/g, (d) => THAI_NUMERALS[Number(d)]);
}

export function applyDigitMode(value: string | number, mode: DigitMode): string {
  return mode === 'THAI' ? toThaiDigits(value) : String(value);
}

export function normalizeDigitMode(raw?: string | null): DigitMode {
  return String(raw ?? '').trim().toUpperCase() === 'THAI' ? 'THAI' : 'ARABIC';
}

export function formatBahtByDigitMode(amount: number, mode: DigitMode): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const text = safe.toLocaleString('th-TH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return applyDigitMode(text, mode);
}

export function formatThaiFullDate(
  isoDate: string | null | undefined,
  mode: DigitMode = 'ARABIC'
): string {
  if (!isoDate) return '-';
  const parts = isoDate.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return isoDate;
  }
  const [y, m, d] = parts;
  if (m < 1 || m > 12) return isoDate;
  return applyDigitMode(`${d} ${THAI_MONTHS_FULL[m - 1]} ${y + 543}`, mode);
}

function convertUnderMillion(num: number): string {
  const n = Math.trunc(num);
  if (n <= 0) return '';
  const s = String(n);
  const len = s.length;
  let out = '';

  for (let i = 0; i < len; i += 1) {
    const d = Number(s[i]);
    const pos = len - i - 1;
    if (d === 0) continue;

    if (pos === 0) {
      out += d === 1 && n > 1 ? 'เอ็ด' : THAI_DIGIT_WORDS[d];
    } else if (pos === 1) {
      if (d === 1) out += 'สิบ';
      else if (d === 2) out += 'ยี่สิบ';
      else out += `${THAI_DIGIT_WORDS[d]}สิบ`;
    } else {
      out += `${THAI_DIGIT_WORDS[d]}${THAI_POS_WORDS[pos]}`;
    }
  }
  return out;
}

function convertPositiveInt(num: number): string {
  const n = Math.trunc(num);
  if (n === 0) return 'ศูนย์';
  if (n < 1_000_000) return convertUnderMillion(n);
  const high = Math.floor(n / 1_000_000);
  const low = n % 1_000_000;
  return `${convertPositiveInt(high)}ล้าน${convertUnderMillion(low)}`;
}

/** แปลงจำนวนเงินบาทเป็นตัวอักษรภาษาไทย (ปัดสตางค์เป็นจำนวนเต็มก่อนอ่าน) */
export function thaiBahtText(amount: number): string {
  if (!Number.isFinite(amount)) return 'ศูนย์บาทถ้วน';
  const totalSatang = Math.round(Math.abs(amount) * 100);
  if (totalSatang === 0) return 'ศูนย์บาทถ้วน';

  const prefix = amount < 0 ? 'ลบ' : '';
  const baht = Math.floor(totalSatang / 100);
  const satang = totalSatang % 100;

  let text = prefix;
  if (baht > 0) {
    text += `${convertPositiveInt(baht)}บาท`;
  }
  if (satang === 0) {
    text += 'ถ้วน';
  } else {
    text += `${convertUnderMillion(satang)}สตางค์`;
  }
  return text;
}