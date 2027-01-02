// lib/association/finance-settings-types.ts

export const FINANCE_VIEW_ROLES = [
  'ADMIN',
  'PRESIDENT',
  'TREASURER',
  'SECRETARY',
  'AUDITOR',
] as const;

export const FINANCE_EDIT_ROLES = ['ADMIN', 'TREASURER'] as const;

export const BANK_OPTIONS = [
  { code: 'KTB', nameTh: 'ธนาคารกรุงไทย (KTB)' },
  { code: 'KBANK', nameTh: 'ธนาคารกสิกรไทย (KBANK)' },
  { code: 'SCB', nameTh: 'ธนาคารไทยพาณิชย์ (SCB)' },
  { code: 'BBL', nameTh: 'ธนาคารกรุงเทพ (BBL)' },
  { code: 'BAY', nameTh: 'ธนาคารกรุงศรีอยุธยา (BAY)' },
  { code: 'TTB', nameTh: 'ธนาคารทหารไทยธนชาต (ttb)' },
  { code: 'GSB', nameTh: 'ธนาคารออมสิน (GSB)' },
  { code: 'BAAC', nameTh: 'ธ.ก.ส. (BAAC)' },
  { code: 'CIMB', nameTh: 'ธนาคารซีไอเอ็มบี ไทย (CIMB)' },
  { code: 'UOB', nameTh: 'ธนาคารยูโอบี (UOB)' },
  { code: 'OTHER', nameTh: 'ธนาคารอื่น ๆ' },
] as const;

export const ACCOUNT_TYPE_OPTIONS = [
  { value: 'SAVINGS', label: 'ออมทรัพย์ (SAVINGS)' },
  { value: 'CURRENT', label: 'กระแสรายวัน (CURRENT)' },
  { value: 'FIXED', label: 'ฝากประจำ (FIXED)' },
] as const;

export const PURPOSE_SCOPE_OPTIONS = [
  { value: 'MEMBER_DUES', label: 'ค่าบำรุง/แรกเข้า/สงเคราะห์ (MEMBER_DUES)' },
  { value: 'GENERAL_RECEIPT', label: 'บริจาค/กิจกรรม/รายรับอื่น (GENERAL_RECEIPT)' },
  { value: 'ALL', label: 'รับเงินได้ทุกประเภท (ALL)' },
] as const;

export const BILLING_CYCLE_OPTIONS = [
  { value: 'ANNUAL', label: 'รายปี (ANNUAL)' },
  { value: 'ONE_TIME', label: 'ครั้งเดียว (ONE_TIME)' },
  { value: 'MONTHLY', label: 'รายเดือน (MONTHLY)' },
  { value: 'LIFETIME', label: 'ตลอดชีพ (LIFETIME)' },
] as const;

export const MEMBER_TYPE_OPTIONS = [
  { value: '', label: 'ใช้ได้ทุกประเภทสมาชิก' },
  { value: 'ORDINARY', label: 'สมาชิกสามัญ (ORDINARY)' },
  { value: 'ASSOCIATE', label: 'สมาชิกวิสามัญ (ASSOCIATE)' },
  { value: 'HONORARY', label: 'สมาชิกกิตติมศักดิ์ (HONORARY)' },
] as const;

export const MONTH_OPTIONS_TH = [
  { value: 1, label: 'มกราคม (1 ม.ค. – 31 ธ.ค.)' },
  { value: 2, label: 'กุมภาพันธ์' },
  { value: 3, label: 'มีนาคม' },
  { value: 4, label: 'เมษายน' },
  { value: 5, label: 'พฤษภาคม' },
  { value: 6, label: 'มิถุนายน' },
  { value: 7, label: 'กรกฎาคม' },
  { value: 8, label: 'สิงหาคม' },
  { value: 9, label: 'กันยายน' },
  { value: 10, label: 'ตุลาคม (ปีงบประมาณ 1 ต.ค. – 30 ก.ย.)' },
  { value: 11, label: 'พฤศจิกายน' },
  { value: 12, label: 'ธันวาคม' },
] as const;

export interface AssociationFinancePolicy {
  fiscal_year_start_month: number;
  entry_fee_label: string | null;
  dues_label: string | null;
  annual_dues_rate: number | null;
  tracking_start_year_be: number | null;
  tracking_start_date: string | null;
  default_digit_mode: string | null;
}

export interface FundTypeOption {
  id: string;
  code: string;
  name_th: string;
  fund_category: string;
  is_restricted: boolean;
  is_active: boolean;
  sort_order: number;
}

export interface FinanceCategoryOption {
  id: string;
  direction: string;
  category_group: string;
  code: string;
  name_th: string;
  is_active: boolean;
  sort_order: number;
}

export interface BankAccountRow {
  id: string;
  bank_code: string;
  account_name: string;
  account_no: string;
  branch_name: string | null;
  account_type: 'SAVINGS' | 'CURRENT' | 'FIXED';
  fund_type_id: string | null;
  promptpay_id: string | null;
  is_default: boolean;
  is_active: boolean;
}

export interface PublicBankAccountRow {
  id: string;
  account_code: string;
  account_label: string;
  bank_code: string;
  bank_name_th: string;
  account_name_th: string;
  account_number: string;
  account_number_digits: string | null;
  promptpay_id: string | null;
  purpose_scope: 'MEMBER_DUES' | 'GENERAL_RECEIPT' | 'ALL';
  allowed_item_codes: string[] | null;
  is_default_for_scope: boolean;
  is_active: boolean;
  sort_order: number;
  notes: string | null;
  ledger_bank_account_id: string | null;
}

export interface FeePlanRow {
  id: string;
  name_th: string;
  member_type: string | null;
  amount: number;
  billing_cycle: string;
  fund_type_id: string | null;
  is_active: boolean;
}

export interface FeeScheduleRow {
  id: string;
  fiscal_year_be: number;
  item_code: string;
  item_label_th: string;
  amount: number;
  is_once_per_member: boolean;
  category_id: string | null;
  bank_account_id: string | null;
  is_active: boolean;
  sort_order: number;
}

export interface OpeningFundLineDTO {
  fund_type_id: string;
  opening_balance: number;
  note: string | null;
}

export interface OpeningAccountLineDTO {
  bank_account_id: string | null;
  opening_balance: number;
  passbook_balance: number | null;
  note: string | null;
}

export interface OpeningBalanceDTO {
  id: string;
  report_date: string;
  fiscal_year_be: number;
  cash_balance: number;
  bank_balance: number;
  loan_balance: number;
  total_balance: number;
  note: string | null;
  status: 'DRAFT' | 'POSTED' | 'CANCELLED';
  updated_at: string;
  fundLines: OpeningFundLineDTO[];
  accountLines: OpeningAccountLineDTO[];
}

export interface CancelledOpeningSummary {
  id: string;
  report_date: string;
  fiscal_year_be: number;
  total_balance: number;
  cancel_reason: string | null;
  cancelled_at: string | null;
}

export interface FinanceActionResult {
  ok: boolean;
  message?: string;
  error?: string;
}

export function getBankNameTh(bankCode: string): string {
  const hit = BANK_OPTIONS.find((b) => b.code === bankCode);
  return hit ? hit.nameTh.replace(/\s*\([^)]+\)$/, '') : bankCode;
}

/** แปลงจำนวนเงินบาทเป็นสตางค์ (จำนวนเต็ม) กันปัญหาทศนิยมลอยตัว */
export function toSatang(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount * 100);
}

export function fromSatang(satang: number): number {
  return Math.round(satang) / 100;
}

export function parseMoneyInput(
  raw: string | number | null | undefined,
  options?: { allowEmpty?: boolean }
): number | null {
  if (raw === null || raw === undefined) return options?.allowEmpty ? null : 0;
  const cleaned = String(raw).replace(/,/g, '').trim();
  if (cleaned === '') return options?.allowEmpty ? null : 0;
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n < 0) return null;
  return fromSatang(toSatang(n));
}

export function formatBaht(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return safe.toLocaleString('th-TH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/** คำนวณปีบัญชี พ.ศ. จากวันที่ ISO (YYYY-MM-DD) และเดือนเริ่มปีบัญชี */
export function calcFiscalYearBE(isoDate: string, startMonth = 1): number {
  const parts = isoDate.slice(0, 10).split('-');
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) {
    return new Date().getFullYear() + 543;
  }
  const sm = Math.min(12, Math.max(1, Math.trunc(startMonth)));
  return sm > 1 && m >= sm ? y + 544 : y + 543;
}

export function formatThaiShortDate(iso: string | null): string {
  if (!iso) return '-';
  const d = new Date(`${iso.slice(0, 10)}T00:00:00+07:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('th-TH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}