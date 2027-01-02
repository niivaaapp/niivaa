// lib/association/finance-receipt-types.ts
import type { PaymentMethod, ReceiptSource, TxStatus } from './finance-tx-types';

export const RECEIPT_VIEW_ROLES = [
  'ADMIN',
  'PRESIDENT',
  'TREASURER',
  'SECRETARY',
  'AUDITOR',
  'REGISTRAR',
] as const;

export const RECEIPT_MANAGE_ROLES = ['ADMIN', 'TREASURER'] as const;

export const RECEIPT_SOURCE_LABELS: Record<string, string> = {
  MEMBERSHIP_FEE: 'ค่าบำรุง / แรกเข้า / สงเคราะห์',
  DONATION: 'เงินบริจาค / ผู้สนับสนุน',
  EVENT_FEE: 'ค่าลงทะเบียน / กิจกรรม',
  WELFARE_RETURN: 'รับคืนเงินสวัสดิการ',
  OTHER: 'รายรับอื่น ๆ',
};

export interface ReceiptListItemDTO {
  id: string;
  receipt_no: string | null;
  receipt_date: string;
  fiscal_year_be: number;
  coverage_year_be: number | null;
  receipt_source: ReceiptSource;
  payer_name: string;
  member_id: string | null;
  member_no: string | null;
  fund_type_id: string | null;
  bank_account_id: string | null;
  total_amount: number;
  payment_method: PaymentMethod | null;
  slip_url: string | null;
  slip_ref_trans_id: string | null;
  note: string | null;
  status: TxStatus;
  cancel_reason: string | null;
  verify_token: string;
  item_count: number;
  linked_tx_id: string | null;
  linked_tx_no: string | null;
  linked_tx_status: TxStatus | null;
}

export interface ReceiptPrintItemDTO {
  id: string;
  line_order: number;
  item_label: string;
  fund_name: string | null;
  coverage_year_be: number | null;
  amount: number;
}

export interface ReceiptPrintDataDTO {
  id: string;
  slug: string;
  receipt_no: string | null;
  receipt_date: string;
  fiscal_year_be: number;
  coverage_year_be: number | null;
  receipt_source: ReceiptSource;
  payer_name: string;
  member_no: string | null;
  event_title: string | null;
  total_amount: number;
  payment_method: PaymentMethod | null;
  bank_label: string | null;
  bank_account_no: string | null;
  slip_ref_trans_id: string | null;
  note: string | null;
  status: TxStatus;
  cancel_reason: string | null;
  verify_token: string;
  items: ReceiptPrintItemDTO[];
  association: {
    name_th: string;
    name_en: string | null;
    registration_no: string | null;
    tax_id: string | null;
    address_text: string | null;
    phone: string | null;
    email: string | null;
    logo_url: string | null;
    seal_image_url: string | null;
    default_digit_mode: string | null;
  };
  signatory: {
    receiver_name: string | null;
    receiver_sig_url: string | null;
    term_label: string | null;
  };
}

export interface ReceiptActionResult {
  ok: boolean;
  receiptNo?: string | null;
  message?: string;
  warning?: string;
  error?: string;
}