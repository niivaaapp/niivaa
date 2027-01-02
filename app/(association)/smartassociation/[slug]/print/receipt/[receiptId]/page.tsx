// app/(association)/smartassociation/[slug]/print/receipt/[receiptId]/page.tsx
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Receipt } from 'lucide-react';
import { ReceiptPrintView } from '@/components/association/ReceiptPrintView';
import { getBankNameTh } from '@/lib/association/finance-settings-types';
import {
  RECEIPT_VIEW_ROLES,
  type ReceiptPrintDataDTO,
} from '@/lib/association/finance-receipt-types';
import type {
  PaymentMethod,
  ReceiptSource,
  TxStatus,
} from '@/lib/association/finance-tx-types';
import { createAssocAdminClient } from '@/lib/association/supabase-admin';
import { requireAssociationTenant } from '@/lib/association/tenant';

export const dynamic = 'force-dynamic';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function PrintReceiptPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; receiptId: string }>;
  searchParams: Promise<{ copy?: string }>;
}) {
  const { slug, receiptId } = await params;
  const sp = await searchParams;

  if (!UUID_RE.test(receiptId)) notFound();

  const ctx = await requireAssociationTenant(slug);
  const roleStr = String(ctx.role);
  if (!(RECEIPT_VIEW_ROLES as readonly string[]).includes(roleStr)) {
    return (
      <main
        style={ctx.cssVars}
        className="min-h-screen bg-[var(--assoc-bg)] px-4 py-12 text-white"
      >
        <div className="mx-auto max-w-lg space-y-4 rounded-2xl border border-amber-400/60 bg-[#002B49] p-6">
          <div className="flex items-center gap-2 text-amber-200">
            <Receipt className="h-6 w-6" />
            <h1 className="text-lg font-bold">ไม่มีสิทธิ์เปิดพิมพ์ใบเสร็จนี้</h1>
          </div>
          <Link
            href={`/smartassociation/${encodeURIComponent(ctx.association.slug)}/dashboard`}
            className="inline-flex items-center gap-2 rounded-xl bg-[#facc15] px-4 py-2 text-sm font-bold text-[#0a1128]"
          >
            <ArrowLeft className="h-4 w-4" />
            กลับแดชบอร์ด
          </Link>
        </div>
      </main>
    );
  }

  const adminDb = createAssocAdminClient();
  const assocId = ctx.association.id;

  const { data: rc, error: rcErr } = await adminDb
    .from('receipts')
    .select(
      'id, receipt_no, receipt_date, fiscal_year_be, coverage_year_be, receipt_source, member_id, event_id, fund_type_id, bank_account_id, board_term_id, payer_name, total_amount, payment_method, slip_ref_trans_id, note, status, cancel_reason, verify_token'
    )
    .eq('association_id', assocId)
    .eq('id', receiptId)
    .maybeSingle();

  if (rcErr || !rc) notFound();

  const [assocRes, itemsRes, fundsRes, boardExactRes, boardCurrentRes, memberRes, bankRes, eventRes] =
    await Promise.all([
      adminDb
        .from('associations')
        .select(
          'name_th, name_en, registration_no, tax_id, address_line, subdistrict, district, province, postal_code, phone, email, logo_url, seal_image_url, default_digit_mode'
        )
        .eq('id', assocId)
        .maybeSingle(),
      adminDb
        .from('receipt_items')
        .select('id, line_order, item_label, fund_type_id, coverage_year_be, amount')
        .eq('association_id', assocId)
        .eq('receipt_id', receiptId)
        .order('line_order', { ascending: true }),
      adminDb
        .from('association_fund_types')
        .select('id, name_th')
        .eq('association_id', assocId),
      rc.board_term_id
        ? adminDb
            .from('board_terms')
            .select('term_label, treasurer_name, treasurer_sig_url')
            .eq('association_id', assocId)
            .eq('id', rc.board_term_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      adminDb
        .from('board_terms')
        .select('term_label, treasurer_name, treasurer_sig_url')
        .eq('association_id', assocId)
        .eq('is_current', true)
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      rc.member_id
        ? adminDb
            .from('members')
            .select('member_no')
            .eq('association_id', assocId)
            .eq('id', rc.member_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      rc.bank_account_id
        ? adminDb
            .from('bank_accounts')
            .select('bank_code, account_name, account_no')
            .eq('association_id', assocId)
            .eq('id', rc.bank_account_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      rc.event_id
        ? adminDb
            .from('association_events')
            .select('title')
            .eq('association_id', assocId)
            .eq('id', rc.event_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

  const fundNameMap = new Map<string, string>(
    (fundsRes.data ?? []).map((f) => [String(f.id), String(f.name_th)])
  );

  const a = assocRes.data;
  const addressText = [
    a?.address_line,
    a?.subdistrict,
    a?.district,
    a?.province,
    a?.postal_code,
  ]
    .map((s) => String(s ?? '').trim())
    .filter(Boolean)
    .join(' ');

  const board = boardExactRes.data ?? boardCurrentRes.data ?? null;

  const printData: ReceiptPrintDataDTO = {
    id: String(rc.id),
    slug: ctx.association.slug,
    receipt_no: (rc.receipt_no as string | null) ?? null,
    receipt_date: String(rc.receipt_date).slice(0, 10),
    fiscal_year_be: Number(rc.fiscal_year_be),
    coverage_year_be:
      rc.coverage_year_be !== null && rc.coverage_year_be !== undefined
        ? Number(rc.coverage_year_be)
        : null,
    receipt_source: String(rc.receipt_source) as ReceiptSource,
    payer_name: String(rc.payer_name ?? ''),
    member_no: (memberRes.data?.member_no as string | null) ?? null,
    event_title: (eventRes.data?.title as string | null) ?? null,
    total_amount: Number(rc.total_amount ?? 0),
    payment_method: (rc.payment_method as PaymentMethod | null) ?? null,
    bank_label: bankRes.data
      ? `${getBankNameTh(String(bankRes.data.bank_code))} (${String(bankRes.data.account_name)})`
      : null,
    bank_account_no: (bankRes.data?.account_no as string | null) ?? null,
    slip_ref_trans_id: (rc.slip_ref_trans_id as string | null) ?? null,
    note: (rc.note as string | null) ?? null,
    status: String(rc.status) as TxStatus,
    cancel_reason: (rc.cancel_reason as string | null) ?? null,
    verify_token: String(rc.verify_token ?? ''),
    items: (itemsRes.data ?? []).map((it) => ({
      id: String(it.id),
      line_order: Number(it.line_order ?? 1),
      item_label: String(it.item_label ?? ''),
      fund_name: it.fund_type_id
        ? fundNameMap.get(String(it.fund_type_id)) ?? null
        : null,
      coverage_year_be:
        it.coverage_year_be !== null && it.coverage_year_be !== undefined
          ? Number(it.coverage_year_be)
          : null,
      amount: Number(it.amount ?? 0),
    })),
    association: {
      name_th: a?.name_th || ctx.association.name_th,
      name_en: (a?.name_en as string | null) ?? null,
      registration_no: (a?.registration_no as string | null) ?? null,
      tax_id: (a?.tax_id as string | null) ?? null,
      address_text: addressText || null,
      phone: (a?.phone as string | null) ?? null,
      email: (a?.email as string | null) ?? null,
      logo_url: (a?.logo_url as string | null) ?? null,
      seal_image_url: (a?.seal_image_url as string | null) ?? null,
      default_digit_mode: (a?.default_digit_mode as string | null) ?? null,
    },
    signatory: {
      receiver_name: (board?.treasurer_name as string | null) ?? null,
      receiver_sig_url: (board?.treasurer_sig_url as string | null) ?? null,
      term_label: (board?.term_label as string | null) ?? null,
    },
  };

  const copyParam = String(sp.copy ?? '').trim().toLowerCase();
  const initialLayout = copyParam === 'dual' ? 'HALF_DUAL' : 'FULL';
  const initialCopyType = copyParam === 'copy' ? 'COPY' : 'ORIGINAL';

  return (
    <ReceiptPrintView
      data={printData}
      initialLayout={initialLayout}
      initialCopyType={initialCopyType}
    />
  );
}