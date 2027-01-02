// lib/association/finance-voucher-types.ts
import type { PaymentMethod, TxStatus } from './finance-tx-types';

/** role ที่อ่านรายการใบสำคัญจ่ายได้ (ตรงตาม RLS vouchers_read) */
export const VOUCHER_VIEW_ROLES = [
  'ADMIN',
  'PRESIDENT',
  'TREASURER',
  'SECRETARY',
  'AUDITOR',
] as const;

/** role ที่สร้าง/แก้/ลบฉบับร่าง DRAFT ได้ (ตรงตาม RLS vouchers_insert / delete_draft) */
export const VOUCHER_DRAFT_ROLES = [
  'ADMIN',
  'TREASURER',
  'SECRETARY',
] as const;

/** role ที่อนุมัติ POST ลงบัญชี financial_transactions และยกเลิก CANCELLED ได้ */
export const VOUCHER_POST_ROLES = ['ADMIN', 'TREASURER'] as const;

export const VOUCHER_TYPE_LABELS: Record<string, string> = {
  PAYMENT: 'ใบสำคัญจ่ายทั่วไป (PAYMENT)',
};

export interface VoucherListItemDTO {
  id: string;
  voucher_no: string | null;
  voucher_date: string;
  fiscal_year_be: number;
  voucher_type: string;
  fund_type_id: string;
  bank_account_id: string | null;
  finance_category_id: string | null;
  event_id: string | null;
  payee_name: string;
  amount: number;
  description: string;
  is_recurring: boolean;
  attachment_url: string | null;
  approved_at: string | null;
  status: TxStatus;
  cancel_reason: string | null;
  linked_tx_id: string | null;
  linked_tx_no: string | null;
  linked_tx_status: TxStatus | null;
}

export interface VoucherPrintDataDTO {
  id: string;
  slug: string;
  voucher_no: string | null;
  voucher_date: string;
  fiscal_year_be: number;
  voucher_type: string;
  fund_name: string;
  category_name: string | null;
  event_title: string | null;
  payee_name: string;
  amount: number;
  description: string;
  is_recurring: boolean;
  attachment_url: string | null;
  payment_method: PaymentMethod | null;
  reference_no: string | null;
  bank_label: string | null;
  bank_account_no: string | null;
  status: TxStatus;
  cancel_reason: string | null;
  association: {
    name_th: string;
    name_en: string | null;
    assoc_type: string | null;
    registration_no: string | null;
    tax_id: string | null;
    address_text: string | null;
    phone: string | null;
    email: string | null;
    logo_url: string | null;
    seal_image_url: string | null;
    default_digit_mode: string | null;
  };
  signatories: {
    term_label: string | null;
    preparer_name: string | null;
    treasurer_name: string | null;
    treasurer_sig_url: string | null;
    approver_name: string | null;
    approver_sig_url: string | null;
  };
}

export interface VoucherActionResult {
  ok: boolean;
  voucherId?: string;
  voucherNo?: string | null;
  message?: string;
  warning?: string;
  error?: string;
}

export interface VoucherUploadResult {
  ok: boolean;
  url?: string;
  error?: string;
}