// lib/association/finance-tx-types.ts
export const TX_MODE_VALUES = [
  'RECEIVE',
  'PAY',
  'DEPOSIT',
  'WITHDRAW',
  'TRANSFER',
  'ADJUSTMENT',
] as const;

export type TxMode = (typeof TX_MODE_VALUES)[number];

export type DbTxType = 'INCOME' | 'EXPENSE' | 'TRANSFER' | 'ADJUSTMENT';
export type PaymentMethod = 'CASH' | 'TRANSFER' | 'PROMPTPAY' | 'CHEQUE';
export type TxStatus = 'DRAFT' | 'POSTED' | 'CANCELLED';
export type ReceiptSource =
  | 'MEMBERSHIP_FEE'
  | 'DONATION'
  | 'EVENT_FEE'
  | 'WELFARE_RETURN'
  | 'OTHER';
export type AdjustmentDirection = 'IN' | 'OUT';

export interface TxModeMeta {
  labelTh: string;
  labelEn: string;
  shortTh: string;
  dbTxType: DbTxType;
  descTh: string;
  badgeClass: string;
  tabActiveClass: string;
  countsAsIncomeExpense: boolean;
}

export const TX_MODE_META: Record<TxMode, TxModeMeta> = {
  RECEIVE: {
    labelTh: 'รับเงิน / รายรับ',
    labelEn: 'RECEIVE',
    shortTh: 'รับเงิน',
    dbTxType: 'INCOME',
    descTh: 'บันทึกเงินสดหรือเงินโอนเข้าบัญชี (เลือกออกใบเสร็จ RC- พร้อมกันได้)',
    badgeClass: 'border-emerald-400/70 bg-emerald-950/90 text-emerald-100',
    tabActiveClass: 'border-emerald-300 bg-emerald-400 text-[#0a1128]',
    countsAsIncomeExpense: true,
  },
  PAY: {
    labelTh: 'จ่ายเงิน / รายจ่าย',
    labelEn: 'PAY',
    shortTh: 'จ่ายเงิน',
    dbTxType: 'EXPENSE',
    descTh: 'บันทึกจ่ายเงินสด โอน หรือเช็ค ออกเลขอ้างอิงใบสำคัญจ่าย PV-',
    badgeClass: 'border-amber-400/70 bg-amber-950/90 text-amber-100',
    tabActiveClass: 'border-amber-300 bg-[#facc15] text-[#0a1128]',
    countsAsIncomeExpense: true,
  },
  DEPOSIT: {
    labelTh: 'นำเงินสดฝากธนาคาร',
    labelEn: 'DEPOSIT',
    shortTh: 'ฝากธนาคาร',
    dbTxType: 'TRANSFER',
    descTh: 'ย้ายเงินสดในมือเข้าบัญชีธนาคาร (ไม่นับเป็นรายรับ–รายจ่าย)',
    badgeClass: 'border-cyan-400/70 bg-cyan-950/90 text-cyan-100',
    tabActiveClass: 'border-cyan-300 bg-cyan-300 text-[#0a1128]',
    countsAsIncomeExpense: false,
  },
  WITHDRAW: {
    labelTh: 'ถอนเงินธนาคารเป็นเงินสด',
    labelEn: 'WITHDRAW',
    shortTh: 'ถอนเงินสด',
    dbTxType: 'TRANSFER',
    descTh: 'ย้ายเงินจากบัญชีธนาคารมาเป็นเงินสดในมือ (ไม่นับเป็นรายรับ–รายจ่าย)',
    badgeClass: 'border-sky-400/70 bg-sky-950/90 text-sky-100',
    tabActiveClass: 'border-sky-300 bg-sky-300 text-[#0a1128]',
    countsAsIncomeExpense: false,
  },
  TRANSFER: {
    labelTh: 'โอนระหว่างบัญชี / กองทุน',
    labelEn: 'TRANSFER',
    shortTh: 'โอนภายใน',
    dbTxType: 'TRANSFER',
    descTh: 'โอนข้ามบัญชีธนาคาร และ/หรือ โอนย้ายระหว่างกองทุน (ไม่นับเป็นรายรับ–รายจ่าย)',
    badgeClass: 'border-teal-400/70 bg-teal-950/90 text-teal-100',
    tabActiveClass: 'border-teal-300 bg-teal-300 text-[#0a1128]',
    countsAsIncomeExpense: false,
  },
  ADJUSTMENT: {
    labelTh: 'ปรับปรุงยอด',
    labelEn: 'ADJUSTMENT',
    shortTh: 'ปรับปรุง',
    dbTxType: 'ADJUSTMENT',
    descTh: 'ปรับปรุงเพิ่ม (+) หรือลด (−) ยอดเงินสด/ธนาคารพร้อมระบุเหตุผลชัดเจน',
    badgeClass: 'border-blue-400/70 bg-blue-950/90 text-blue-100',
    tabActiveClass: 'border-blue-300 bg-blue-300 text-[#0a1128]',
    countsAsIncomeExpense: false,
  },
};

export const PAYMENT_METHOD_OPTIONS: Array<{
  value: PaymentMethod;
  label: string;
}> = [
  { value: 'CASH', label: 'เงินสด (CASH)' },
  { value: 'TRANSFER', label: 'โอนเงินเข้า/ออกบัญชี (TRANSFER)' },
  { value: 'PROMPTPAY', label: 'พร้อมเพย์ (PROMPTPAY)' },
  { value: 'CHEQUE', label: 'เช็คธนาคาร (CHEQUE)' },
];

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  CASH: 'เงินสด',
  TRANSFER: 'โอนธนาคาร',
  PROMPTPAY: 'พร้อมเพย์',
  CHEQUE: 'เช็ค',
};

export const RECEIPT_SOURCE_OPTIONS: Array<{
  value: ReceiptSource;
  label: string;
}> = [
  { value: 'MEMBERSHIP_FEE', label: 'ค่าบำรุง / ค่าแรกเข้า / สงเคราะห์' },
  { value: 'DONATION', label: 'เงินบริจาค / ผู้สนับสนุน' },
  { value: 'EVENT_FEE', label: 'ค่าลงทะเบียน / กิจกรรม' },
  { value: 'WELFARE_RETURN', label: 'รับคืนเงินสวัสดิการ / เงินเหลือคืน' },
  { value: 'OTHER', label: 'รายรับอื่น ๆ' },
];

export function isTxMode(raw?: string | null): raw is TxMode {
  if (!raw) return false;
  return (TX_MODE_VALUES as readonly string[]).includes(raw.toUpperCase());
}

export function inferTxMode(row: {
  tx_type: string;
  bank_account_id: string | null;
  counter_account_id: string | null;
}): TxMode {
  if (row.tx_type === 'INCOME') return 'RECEIVE';
  if (row.tx_type === 'EXPENSE') return 'PAY';
  if (row.tx_type === 'ADJUSTMENT') return 'ADJUSTMENT';
  if (!row.bank_account_id && row.counter_account_id) return 'DEPOSIT';
  if (row.bank_account_id && !row.counter_account_id) return 'WITHDRAW';
  return 'TRANSFER';
}

export interface EventOption {
  id: string;
  title: string;
  start_date: string | null;
}

export interface MemberOption {
  id: string;
  member_no: string | null;
  full_name: string;
  status: string;
}

export interface TxEditableDraftDTO {
  id: string;
  tx_mode: TxMode;
  tx_date: string;
  fund_type_id: string;
  counter_fund_type_id: string | null;
  finance_category_id: string | null;
  bank_account_id: string | null;
  counter_account_id: string | null;
  adjustment_direction: AdjustmentDirection | null;
  amount: number;
  description: string;
  payee_or_payer: string | null;
  payment_method: PaymentMethod;
  reference_no: string | null;
  event_id: string | null;
  member_id: string | null;
  attachment_url: string | null;
  receipt_id: string | null;
  receipt_source: ReceiptSource;
  coverage_year_be: number | null;
}

export interface TxListItemDTO {
  id: string;
  fiscal_year_be: number;
  tx_date: string;
  tx_no: string | null;
  tx_type: DbTxType;
  tx_mode: TxMode;
  fund_type_id: string;
  counter_fund_type_id: string | null;
  finance_category_id: string | null;
  bank_account_id: string | null;
  counter_account_id: string | null;
  adjustment_direction: AdjustmentDirection | null;
  amount: number;
  description: string;
  payee_or_payer: string | null;
  payment_method: PaymentMethod | null;
  reference_no: string | null;
  event_id: string | null;
  member_id: string | null;
  receipt_id: string | null;
  receipt_no: string | null;
  receipt_status: string | null;
  attachment_url: string | null;
  status: TxStatus;
  cancel_reason: string | null;
  cancelled_at: string | null;
  created_at: string;
}

export interface TxActionResult {
  ok: boolean;
  txId?: string;
  txNo?: string | null;
  receiptNo?: string | null;
  message?: string;
  warning?: string;
  error?: string;
}

export interface UploadAttachmentResult {
  ok: boolean;
  url?: string;
  error?: string;
}

/** ป้องกัน Formula Injection ใน Excel เวลาเปิดไฟล์ CSV */
export function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}