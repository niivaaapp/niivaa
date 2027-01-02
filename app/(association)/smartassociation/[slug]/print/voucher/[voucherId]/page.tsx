// app/(association)/smartassociation/[slug]/print/voucher/[voucherId]/page.tsx
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, FileText } from 'lucide-react';
import { VoucherPrintView } from '@/components/association/VoucherPrintView';
import { getBankNameTh } from '@/lib/association/finance-settings-types';
import {
  VOUCHER_VIEW_ROLES,
  type VoucherPrintDataDTO,
} from '@/lib/association/finance-voucher-types';
import type { PaymentMethod, TxStatus } from '@/lib/association/finance-tx-types';
import { createAssocAdminClient } from '@/lib/association/supabase-admin';
import { requireAssociationTenant } from '@/lib/association/tenant';

export const dynamic = 'force-dynamic';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function PrintVoucherPage({
  params,
}: {
  params: Promise<{ slug: string; voucherId: string }>;
}) {
  const { slug, voucherId } = await params;
  if (!UUID_RE.test(voucherId)) notFound();

  const ctx = await requireAssociationTenant(slug);
  const roleStr = String(ctx.role);
  if (!(VOUCHER_VIEW_ROLES as readonly string[]).includes(roleStr)) {
    return (
      <main
        style={ctx.cssVars}
        className="min-h-screen bg-[var(--assoc-bg)] px-4 py-12 text-white"
      >
        <div className="mx-auto max-w-lg space-y-4 rounded-2xl border border-amber-400/60 bg-[#002B49] p-6">
          <div className="flex items-center gap-2 text-amber-200">
            <FileText className="h-6 w-6" />
            <h1 className="text-lg font-bold">ไม่มีสิทธิ์เปิดพิมพ์ใบสำคัญจ่ายนี้</h1>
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

  const { data: v, error: vErr } = await adminDb
    .from('payment_vouchers')
    .select(
      'id, voucher_no, voucher_date, fiscal_year_be, voucher_type, fund_type_id, bank_account_id, finance_category_id, event_id, board_term_id, payee_name, amount, description, is_recurring, attachment_url, status, cancel_reason'
    )
    .eq('association_id', assocId)
    .eq('id', voucherId)
    .maybeSingle();

  if (vErr || !v) notFound();

  const [
    assocRes,
    fundRes,
    catRes,
    bankRes,
    eventRes,
    boardExactRes,
    boardCurrentRes,
    txRes,
  ] = await Promise.all([
    adminDb
      .from('associations')
      .select(
        'name_th, name_en, assoc_type, registration_no, tax_id, address_line, subdistrict, district, province, postal_code, phone, email, logo_url, seal_image_url, default_digit_mode'
      )
      .eq('id', assocId)
      .maybeSingle(),
    adminDb
      .from('association_fund_types')
      .select('name_th')
      .eq('association_id', assocId)
      .eq('id', v.fund_type_id)
      .maybeSingle(),
    v.finance_category_id
      ? adminDb
          .from('finance_categories')
          .select('name_th')
          .eq('association_id', assocId)
          .eq('id', v.finance_category_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    v.bank_account_id
      ? adminDb
          .from('bank_accounts')
          .select('bank_code, account_name, account_no')
          .eq('association_id', assocId)
          .eq('id', v.bank_account_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    v.event_id
      ? adminDb
          .from('association_events')
          .select('title')
          .eq('association_id', assocId)
          .eq('id', v.event_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    v.board_term_id
      ? adminDb
          .from('board_terms')
          .select(
            'term_label, president_name, president_sig_url, treasurer_name, treasurer_sig_url, secretary_name'
          )
          .eq('association_id', assocId)
          .eq('id', v.board_term_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    adminDb
      .from('board_terms')
      .select(
        'term_label, president_name, president_sig_url, treasurer_name, treasurer_sig_url, secretary_name'
      )
      .eq('association_id', assocId)
      .eq('is_current', true)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    adminDb
      .from('financial_transactions')
      .select('payment_method, reference_no')
      .eq('association_id', assocId)
      .eq('voucher_id', v.id)
      .neq('status', 'CANCELLED')
      .maybeSingle(),
  ]);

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

  const printData: VoucherPrintDataDTO = {
    id: String(v.id),
    slug: ctx.association.slug,
    voucher_no: (v.voucher_no as string | null) ?? null,
    voucher_date: String(v.voucher_date).slice(0, 10),
    fiscal_year_be: Number(v.fiscal_year_be),
    voucher_type: String(v.voucher_type ?? 'PAYMENT'),
    fund_name: String(fundRes.data?.name_th ?? '-'),
    category_name: (catRes.data?.name_th as string | null) ?? null,
    event_title: (eventRes.data?.title as string | null) ?? null,
    payee_name: String(v.payee_name ?? ''),
    amount: Number(v.amount ?? 0),
    description: String(v.description ?? ''),
    is_recurring: Boolean(v.is_recurring),
    attachment_url: (v.attachment_url as string | null) ?? null,
    payment_method: (txRes.data?.payment_method as PaymentMethod | null) ?? null,
    reference_no: (txRes.data?.reference_no as string | null) ?? null,
    bank_label: bankRes.data
      ? `${getBankNameTh(String(bankRes.data.bank_code))} (${String(bankRes.data.account_name)})`
      : null,
    bank_account_no: (bankRes.data?.account_no as string | null) ?? null,
    status: String(v.status) as TxStatus,
    cancel_reason: (v.cancel_reason as string | null) ?? null,
    association: {
      name_th: a?.name_th || ctx.association.name_th,
      name_en: (a?.name_en as string | null) ?? null,
      assoc_type: (a?.assoc_type as string | null) ?? null,
      registration_no: (a?.registration_no as string | null) ?? null,
      tax_id: (a?.tax_id as string | null) ?? null,
      address_text: addressText || null,
      phone: (a?.phone as string | null) ?? null,
      email: (a?.email as string | null) ?? null,
      logo_url: (a?.logo_url as string | null) ?? null,
      seal_image_url: (a?.seal_image_url as string | null) ?? null,
      default_digit_mode: (a?.default_digit_mode as string | null) ?? null,
    },
    signatories: {
      term_label: (board?.term_label as string | null) ?? null,
      preparer_name: (board?.secretary_name as string | null) ?? null,
      treasurer_name: (board?.treasurer_name as string | null) ?? null,
      treasurer_sig_url: (board?.treasurer_sig_url as string | null) ?? null,
      approver_name: (board?.president_name as string | null) ?? null,
      approver_sig_url: (board?.president_sig_url as string | null) ?? null,
    },
  };

  return <VoucherPrintView data={printData} />;
}