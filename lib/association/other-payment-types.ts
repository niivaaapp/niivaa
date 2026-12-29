// lib/association/other-payment-types.ts
export type PayerType = 'MEMBER' | 'NON_MEMBER' | 'ANONYMOUS';
export type OtherPaymentMethod = 'BANK_TRANSFER' | 'PROMPTPAY' | 'CASH';

export interface PublicAssocHeader {
  id: string;
  slug: string;
  name_th: string;
  logo_url: string | null;
  logo_bg_mode: string;
}

export interface OtherBankOption {
  id: string;
  account_code: string;
  account_label: string;
  bank_code: string;
  bank_name_th: string;
  account_name_th: string;
  account_number: string;
  account_number_digits: string;
  promptpay_id: string | null;
  purpose_scope: 'MEMBER_DUES' | 'GENERAL_RECEIPT' | 'ALL';
  is_default_for_scope: boolean;
}

export interface FinanceCategoryOption {
  id: string;
  code: string;
  label_th: string;
  kind: 'INCOME' | 'EXPENSE' | 'OTHER';
}

export interface AssocEventOption {
  id: string;
  fiscal_year_be: number;
  event_code: string | null;
  title_th: string;
  description: string | null;
  event_date: string | null;
  location_th: string | null;
  default_fee_amount: number | null;
  default_bank_account_id: string | null;
  category_id: string | null;
  status: 'DRAFT' | 'OPEN' | 'CLOSED' | 'CANCELLED';
  is_public: boolean;
}

export interface EventSummaryRow {
  event_id: string;
  fiscal_year_be: number;
  title_th: string;
  event_date: string | null;
  status: string;
  default_fee_amount: number | null;
  verified_receipt_count: number;
  pending_receipt_count: number;
  total_income_verified: number;
  total_income_pending: number;
  expense_count: number;
  total_expense: number;
  net_balance: number;
}

export interface EventExpenseRow {
  id: string;
  event_id: string;
  fiscal_year_be: number;
  expense_date: string;
  expense_time: string | null;
  category_id: string | null;
  description: string;
  vendor_name: string | null;
  amount: number;
  payment_method: OtherPaymentMethod;
  bank_account_id: string | null;
  receipt_ref: string | null;
  status: 'ACTIVE' | 'CANCELLED';
}

export interface OtherReceiptRow {
  id: string;
  receipt_no: string | null;
  member_id: string | null;
  payer_type: PayerType;
  payer_name: string;
  payer_phone: string | null;
  payer_email: string | null;
  reported_member_no: string | null;
  is_anonymous: boolean;
  bank_account_id: string | null;
  bank_account_label: string;
  event_id: string | null;
  event_title: string | null;
  payment_date: string;
  payment_time: string | null;
  paid_at: string | null;
  total_amount: number;
  payment_method: OtherPaymentMethod;
  status: 'PENDING' | 'VERIFIED' | 'REJECTED' | 'CANCELLED';
  entry_source: string;
  note: string | null;
  reject_reason: string | null;
  slip_storage_path: string | null;
  items: Array<{
    item_code: string;
    item_label_th: string;
    fiscal_year_be: number;
    amount: number;
    event_id: string | null;
  }>;
}

export interface MemberPickerOption {
  id: string;
  member_no: string | null;
  prefix: string | null;
  first_name: string;
  last_name: string;
  phone: string | null;
  email: string | null;
}

export function normalizeFinanceCategories(
  rows: Array<Record<string, unknown>>
): FinanceCategoryOption[] {
  return rows.map((row) => {
    const rawKind = String(
      row.direction ?? row.category_type ?? row.kind ?? row.type ?? ''
    ).toUpperCase();
    const kind: FinanceCategoryOption['kind'] =
      rawKind.includes('EXP') || rawKind === 'OUT'
        ? 'EXPENSE'
        : rawKind.includes('INC') || rawKind === 'IN' || rawKind === ''
        ? 'INCOME'
        : 'OTHER';
    const label = String(
      row.name_th ?? row.label_th ?? row.name ?? row.title ?? row.code ?? 'หมวดรายรับ'
    ).trim();
    const code = String(row.code ?? row.item_code ?? 'OTHER_INCOME').trim();
    return {
      id: String(row.id),
      code,
      label_th: label,
      kind,
    };
  });
}