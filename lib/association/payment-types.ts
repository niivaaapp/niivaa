// lib/association/payment-types.ts
export type PurposeScope = 'MEMBER_DUES' | 'GENERAL_RECEIPT' | 'ALL';
export type DuesPaymentMode = 'NEW_MEMBER' | 'EXISTING_MEMBER';
export type PaymentMethod = 'BANK_TRANSFER' | 'PROMPTPAY' | 'CASH' | 'LEGACY_UNKNOWN';
export type ReceiptStatus = 'PENDING' | 'VERIFIED' | 'REJECTED' | 'CANCELLED';

export interface BankAccountRow {
  id: string;
  account_code: string;
  account_label: string;
  bank_code: string;
  bank_name_th: string;
  account_name_th: string;
  account_number: string;
  account_number_digits: string;
  promptpay_id: string | null;
  purpose_scope: PurposeScope;
  allowed_item_codes: string[] | null;
  is_default_for_scope: boolean;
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
}

export interface MemberSimpleRow {
  id: string;
  member_no: string | null;
  prefix: string | null;
  first_name: string;
  last_name: string;
  status: string;
  email: string | null;
  has_entry_fee: boolean;
  paid_years: Record<number, { status: ReceiptStatus; items: string[] }>;
}

export interface ReceiptListRow {
  id: string;
  receipt_no: string | null;
  member_id: string | null;
  payer_name: string;
  bank_account_id: string | null;
  bank_account_label: string;
  receipt_group: 'MEMBER_DUES' | 'GENERAL_RECEIPT';
  payment_mode: string | null;
  payment_date: string;
  total_amount: number;
  payment_method: PaymentMethod;
  status: ReceiptStatus;
  entry_source: string;
  note: string | null;
  reject_reason: string | null;
  slip_signed_url: string | null;
  items: Array<{ fiscal_year_be: number; item_code: string; item_label_th: string; amount: number }>;
}

export interface BankSummaryRow {
  bank_account_id: string | null;
  account_code: string;
  account_label: string;
  receipt_group: 'MEMBER_DUES' | 'GENERAL_RECEIPT';
  fiscal_year_be: number;
  item_code: string;
  receipt_count: number;
  total_amount: number;
}

// โครงแถว Excel Matrix (1 แถว = สมาชิก 1 คน)
export interface BackfillMatrixInputRow {
  rowNo: number;
  memberNo: string;
  fullName?: string;
  entryFeeYear?: string; // เช่น "2567" หรือว่าง
  years: Record<number, string>; // เช่น { 2566: "1250", 2567: "1250", ... }
  note?: string;
}

export interface BackfillPreviewItem {
  rowNo: number;
  memberId: string | null;
  memberNo: string;
  memberName: string;
  level: 'READY' | 'SKIP_DUPLICATE' | 'ERROR';
  messages: string[];
  plannedByYear: Array<{
    fiscalYearBE: number;
    items: Array<{ item_code: string; item_label_th: string; amount: number }>;
    subtotal: number;
  }>;
  totalAmount: number;
}