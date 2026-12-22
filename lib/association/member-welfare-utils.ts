// lib/association/member-welfare-utils.ts
export type DigitMode = 'ARABIC' | 'THAI';

export type RelationshipCode =
  | 'WIFE'
  | 'HUSBAND'
  | 'CHILD'
  | 'FATHER'
  | 'MOTHER'
  | 'OLDER_SIBLING'
  | 'YOUNGER_SIBLING'
  | 'OTHER';

export type GenderCode = 'MALE' | 'FEMALE' | 'OTHER';

export type MemberStatus =
  | 'PENDING'
  | 'ACTIVE'
  | 'INACTIVE'
  | 'RESIGNED'
  | 'DECEASED'
  | 'REJECTED';

export type FinanceDirection = 'INCOME' | 'EXPENSE';

export type FinanceCategoryGroup =
  | 'MEMBERSHIP'
  | 'DONATION'
  | 'EVENT_INCOME'
  | 'WELFARE_BENEFIT'
  | 'EVENT_EXPENSE'
  | 'OPERATING';

export type ClaimTypeCode =
  | 'DEATH'
  | 'MEDICAL'
  | 'HOSPITAL_VISIT'
  | 'ASSISTANCE'
  | 'SCHOLARSHIP'
  | 'DISASTER'
  | 'OTHER';

export const RELATIONSHIP_OPTIONS: Array<{ value: RelationshipCode; label: string }> = [
  { value: 'WIFE', label: 'ภรรยา' },
  { value: 'HUSBAND', label: 'สามี' },
  { value: 'CHILD', label: 'บุตร' },
  { value: 'FATHER', label: 'บิดา' },
  { value: 'MOTHER', label: 'มารดา' },
  { value: 'OLDER_SIBLING', label: 'พี่' },
  { value: 'YOUNGER_SIBLING', label: 'น้อง' },
  { value: 'OTHER', label: 'อื่นๆ (ระบุ)' },
];

export const GENDER_OPTIONS: Array<{ value: GenderCode; label: string }> = [
  { value: 'MALE', label: 'ชาย' },
  { value: 'FEMALE', label: 'หญิง' },
  { value: 'OTHER', label: 'อื่นๆ' },
];

export const MEMBER_STATUS_META: Record<
  MemberStatus,
  { label: string; badgeCls: string }
> = {
  PENDING: {
    label: 'รออนุมัติ',
    badgeCls: 'border-amber-400/70 bg-amber-500/15 text-amber-200',
  },
  ACTIVE: {
    label: 'สมาชิกปกติ',
    badgeCls: 'border-[#98FB98]/70 bg-[#008080]/25 text-[#98FB98]',
  },
  INACTIVE: {
    label: 'พ้นสภาพชั่วคราว',
    badgeCls: 'border-slate-400/60 bg-slate-700/40 text-slate-200',
  },
  RESIGNED: {
    label: 'ลาออก',
    badgeCls: 'border-slate-500/60 bg-slate-700/40 text-slate-300',
  },
  DECEASED: {
    label: 'เสียชีวิต',
    badgeCls: 'border-slate-500/60 bg-slate-800/70 text-slate-300',
  },
  REJECTED: {
    label: 'ไม่อนุมัติ',
    badgeCls: 'border-amber-500/60 bg-amber-900/30 text-amber-200',
  },
};

export const FINANCE_GROUP_OPTIONS: Record<
  FinanceDirection,
  Array<{ value: FinanceCategoryGroup; label: string; hint: string }>
> = {
  INCOME: [
    {
      value: 'MEMBERSHIP',
      label: 'ค่าสมาชิก / เงินฝากสงเคราะห์',
      hint: 'เช่น ค่าธรรมเนียมแรกเข้า, ค่าบำรุงสมาคม/เงินฝากเพื่อสงเคราะห์ล่วงหน้า',
    },
    {
      value: 'DONATION',
      label: 'เงินบริจาค',
      hint: 'เช่น เงินบริจาคทั่วไป, เงินบริจาคสมทบกองทุน',
    },
    {
      value: 'EVENT_INCOME',
      label: 'รายรับกิจกรรม',
      hint: 'เช่น ค่าลงทะเบียนเข้าร่วมกิจกรรม, ค่าทัศนศึกษา',
    },
  ],
  EXPENSE: [
    {
      value: 'WELFARE_BENEFIT',
      label: 'รายจ่ายตามข้อบังคับ / สวัสดิการ',
      hint: 'เช่น เงินสงเคราะห์, เงินช่วยเหลือ, ค่าสวัสดิการเยี่ยมไข้',
    },
    {
      value: 'EVENT_EXPENSE',
      label: 'ค่าใช้จ่ายในการจัดกิจกรรม',
      hint: 'เช่น ค่าที่พัก, ค่าจัดเลี้ยง, ค่าจ้างเหมาพาหนะ',
    },
    {
      value: 'OPERATING',
      label: 'ค่าใช้จ่ายบริหารทั่วไป',
      hint: 'เช่น ค่าเอกสาร, ค่าไปรษณีย์, ค่าธรรมเนียมธนาคาร',
    },
  ],
};

export const CLAIM_TYPE_OPTIONS: Array<{ value: ClaimTypeCode; label: string }> = [
  { value: 'HOSPITAL_VISIT', label: 'เยี่ยมให้กำลังใจกรณีเจ็บป่วย' },
  { value: 'ASSISTANCE', label: 'เงินช่วยเหลือตามข้อบังคับ' },
  { value: 'DEATH', label: 'เงินสงเคราะห์กรณีเสียชีวิต' },
  { value: 'MEDICAL', label: 'ค่ารักษาพยาบาล / สวัสดิการสุขภาพ' },
  { value: 'SCHOLARSHIP', label: 'ทุนการศึกษา' },
  { value: 'DISASTER', label: 'เงินช่วยเหลือกรณีประสบภัย' },
  { value: 'OTHER', label: 'สวัสดิการอื่นๆ' },
];

export function getRelationshipLabel(
  code?: string | null,
  other?: string | null
): string {
  if (!code) return '-';
  if (code === 'OTHER') return other?.trim() || 'อื่นๆ';
  return RELATIONSHIP_OPTIONS.find((o) => o.value === code)?.label ?? code;
}

export function getGenderLabel(code?: string | null): string {
  if (!code) return '-';
  return GENDER_OPTIONS.find((o) => o.value === code)?.label ?? code;
}

export function getClaimTypeLabel(code?: string | null): string {
  if (!code) return '-';
  return CLAIM_TYPE_OPTIONS.find((o) => o.value === code)?.label ?? code;
}

export function getMemberStatusMeta(status?: string | null) {
  const key = (status ?? 'PENDING') as MemberStatus;
  return (
    MEMBER_STATUS_META[key] ?? {
      label: status ?? '-',
      badgeCls: 'border-slate-500/60 bg-slate-700/40 text-slate-200',
    }
  );
}

const THAI_DIGITS = ['๐', '๑', '๒', '๓', '๔', '๕', '๖', '๗', '๘', '๙'];

export function toThaiDigits(input: string | number | null | undefined): string {
  if (input === null || input === undefined) return '';
  return String(input).replace(/\d/g, (d) => THAI_DIGITS[Number(d)] ?? d);
}

export function formatDigits(
  input: string | number | null | undefined,
  mode: DigitMode
): string {
  const str = input === null || input === undefined ? '' : String(input);
  return mode === 'THAI' ? toThaiDigits(str) : str;
}

export function formatMoney(
  amount: number | string | null | undefined,
  mode: DigitMode = 'ARABIC'
): string {
  const num = Number(amount) || 0;
  const formatted = num.toLocaleString('th-TH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return formatDigits(formatted, mode);
}

export function formatThaiDate(
  isoDate?: string | null,
  mode: DigitMode = 'ARABIC',
  style: 'short' | 'long' = 'short'
): string {
  if (!isoDate) return '-';
  const clean = isoDate.slice(0, 10);
  const d = new Date(`${clean}T00:00:00+07:00`);
  if (Number.isNaN(d.getTime())) return formatDigits(isoDate, mode);
  const out = d.toLocaleDateString('th-TH', {
    timeZone: 'Asia/Bangkok',
    day: 'numeric',
    month: style === 'long' ? 'long' : 'short',
    year: 'numeric',
  });
  return formatDigits(out, mode);
}

export function getBangkokTodayISO(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

export function getCurrentBuddhistYear(): number {
  const today = getBangkokTodayISO();
  return Number(today.slice(0, 4)) + 543;
}

export function calcAgeYears(
  birthDateISO?: string | null,
  referenceISO?: string
): number | null {
  if (!birthDateISO) return null;
  const clean = birthDateISO.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return null;
  const ref = (referenceISO ?? getBangkokTodayISO()).slice(0, 10);
  const [by, bm, bd] = clean.split('-').map(Number);
  const [ry, rm, rd] = ref.split('-').map(Number);
  let age = ry - by;
  if (rm < bm || (rm === bm && rd < bd)) age -= 1;
  return age >= 0 && age <= 130 ? age : null;
}

export function isValidThaiNationalId(id: string): boolean {
  if (!/^\d{13}$/.test(id)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    sum += Number(id[i]) * (13 - i);
  }
  const check = (11 - (sum % 11)) % 10;
  return check === Number(id[12]);
}