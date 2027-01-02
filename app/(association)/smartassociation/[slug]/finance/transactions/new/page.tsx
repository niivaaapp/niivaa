// app/(association)/smartassociation/[slug]/finance/transactions/new/page.tsx
import Link from 'next/link';
import { ArrowLeft, FileText } from 'lucide-react';
import { FinanceTxFormClient } from '@/components/association/FinanceTxFormClient';
import { FinanceSubNav } from '@/components/association/FinanceSubNav';
import {
  FINANCE_EDIT_ROLES,
  FINANCE_VIEW_ROLES,
  type BankAccountRow,
  type FinanceCategoryOption,
  type FundTypeOption,
} from '@/lib/association/finance-settings-types';
import {
  inferTxMode,
  isTxMode,
  type AdjustmentDirection,
  type EventOption,
  type MemberOption,
  type PaymentMethod,
  type ReceiptSource,
  type TxEditableDraftDTO,
  type TxMode,
} from '@/lib/association/finance-tx-types';
import { compareMemberNo } from '@/lib/association/staff-types';
import { createAssocAdminClient } from '@/lib/association/supabase-admin';
import { requireAssociationTenant } from '@/lib/association/tenant';

export const dynamic = 'force-dynamic';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function ErrorBox({ message }: { message: string }) {
  return (
    <main className="min-h-screen bg-[#0a1128] px-4 py-12 text-white">
      <div className="mx-auto max-w-lg rounded-2xl border border-amber-400/60 bg-[#002B49] p-6">
        <h1 className="text-lg font-bold text-amber-200">
          ไม่สามารถโหลดฟอร์มบันทึกรายการรับ–จ่ายได้
        </h1>
        <p className="mt-2 text-sm text-slate-200">{message}</p>
      </div>
    </main>
  );
}

export default async function FinanceTransactionNewPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ type?: string; edit?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const ctx = await requireAssociationTenant(slug);
  const roleStr = String(ctx.role);
  const canView = (FINANCE_VIEW_ROLES as readonly string[]).includes(roleStr);
  const canEdit = (FINANCE_EDIT_ROLES as readonly string[]).includes(roleStr);

  if (!canView) {
    return (
      <main
        style={ctx.cssVars}
        className="min-h-screen bg-[var(--assoc-bg)] px-4 py-12 text-[var(--assoc-text,#FFFFFF)]"
      >
        <div className="mx-auto max-w-lg space-y-4 rounded-2xl border border-amber-400/60 bg-[#002B49] p-6 text-white">
          <div className="flex items-center gap-2 text-amber-200">
            <FileText className="h-6 w-6 shrink-0" />
            <h1 className="text-lg font-bold">ไม่มีสิทธิ์เปิดหน้าบันทึกรายการการเงิน</h1>
          </div>
          <p className="text-sm text-slate-200">
            บทบาท <strong>{roleStr}</strong> ไม่ได้รับอนุญาตให้เปิดดูหรือบันทึกรายการรับ–จ่ายของสมาคม
          </p>
          <Link
            href={`/smartassociation/${encodeURIComponent(ctx.association.slug)}/dashboard`}
            className="inline-flex items-center gap-2 rounded-xl bg-[#facc15] px-4 py-2 text-sm font-bold text-[#0a1128] hover:bg-amber-300"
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

  const [assocRes, fundsRes, catsRes, banksRes, eventsRes, membersRes, reportsRes] =
    await Promise.all([
      adminDb
        .from('associations')
        .select('fiscal_year_start_month')
        .eq('id', assocId)
        .maybeSingle(),
      adminDb
        .from('association_fund_types')
        .select('id, code, name_th, fund_category, is_restricted, is_active, sort_order')
        .eq('association_id', assocId)
        .order('sort_order', { ascending: true })
        .order('code', { ascending: true }),
      adminDb
        .from('finance_categories')
        .select('id, direction, category_group, code, name_th, is_active, sort_order')
        .eq('association_id', assocId)
        .order('sort_order', { ascending: true })
        .order('code', { ascending: true }),
      adminDb
        .from('bank_accounts')
        .select(
          'id, bank_code, account_name, account_no, branch_name, account_type, fund_type_id, promptpay_id, is_default, is_active'
        )
        .eq('association_id', assocId)
        .order('is_default', { ascending: false })
        .order('bank_code', { ascending: true }),
      adminDb
        .from('association_events')
        .select('id, title, start_date')
        .eq('association_id', assocId)
        .order('start_date', { ascending: false })
        .limit(100),
      adminDb
        .from('members')
        .select('id, member_no, prefix, first_name, last_name, status')
        .eq('association_id', assocId),
      adminDb
        .from('daily_balance_reports')
        .select('report_date, is_opening_balance')
        .eq('association_id', assocId)
        .eq('status', 'POSTED')
        .order('report_date', { ascending: false }),
    ]);

  const firstErr =
    assocRes.error ||
    fundsRes.error ||
    catsRes.error ||
    banksRes.error ||
    eventsRes.error ||
    membersRes.error ||
    reportsRes.error;
  if (firstErr) return <ErrorBox message={firstErr.message} />;

  let openingDate: string | null = null;
  let lastClosedDate: string | null = null;
  for (const r of reportsRes.data ?? []) {
    const d = String(r.report_date).slice(0, 10);
    if (r.is_opening_balance && !openingDate) openingDate = d;
    if (!r.is_opening_balance && !lastClosedDate) lastClosedDate = d;
  }

  let initialDraft: TxEditableDraftDTO | null = null;
  const editId = sp.edit?.trim();
  if (editId && UUID_RE.test(editId)) {
    const { data: txRow } = await adminDb
      .from('financial_transactions')
      .select(
        'id, tx_type, tx_date, fund_type_id, counter_fund_type_id, finance_category_id, bank_account_id, counter_account_id, adjustment_direction, amount, description, payee_or_payer, payment_method, reference_no, event_id, member_id, attachment_url, receipt_id, status'
      )
      .eq('association_id', assocId)
      .eq('id', editId)
      .maybeSingle();

    if (txRow && txRow.status === 'DRAFT') {
      let receiptSource: ReceiptSource = 'OTHER';
      let coverageYearBe: number | null = null;
      if (txRow.receipt_id) {
        const { data: rc } = await adminDb
          .from('receipts')
          .select('receipt_source, coverage_year_be')
          .eq('association_id', assocId)
          .eq('id', txRow.receipt_id)
          .maybeSingle();
        if (rc?.receipt_source) {
          receiptSource = rc.receipt_source as ReceiptSource;
        }
        if (rc?.coverage_year_be !== null && rc?.coverage_year_be !== undefined) {
          coverageYearBe = Number(rc.coverage_year_be);
        }
      }

      initialDraft = {
        id: txRow.id as string,
        tx_mode: inferTxMode({
          tx_type: String(txRow.tx_type),
          bank_account_id: (txRow.bank_account_id as string | null) ?? null,
          counter_account_id: (txRow.counter_account_id as string | null) ?? null,
        }),
        tx_date: String(txRow.tx_date).slice(0, 10),
        fund_type_id: String(txRow.fund_type_id),
        counter_fund_type_id: (txRow.counter_fund_type_id as string | null) ?? null,
        finance_category_id: (txRow.finance_category_id as string | null) ?? null,
        bank_account_id: (txRow.bank_account_id as string | null) ?? null,
        counter_account_id: (txRow.counter_account_id as string | null) ?? null,
        adjustment_direction:
          (txRow.adjustment_direction as AdjustmentDirection | null) ?? null,
        amount: Number(txRow.amount ?? 0),
        description: String(txRow.description ?? ''),
        payee_or_payer: (txRow.payee_or_payer as string | null) ?? null,
        payment_method: ((txRow.payment_method as string | null) ?? 'CASH') as PaymentMethod,
        reference_no: (txRow.reference_no as string | null) ?? null,
        event_id: (txRow.event_id as string | null) ?? null,
        member_id: (txRow.member_id as string | null) ?? null,
        attachment_url: (txRow.attachment_url as string | null) ?? null,
        receipt_id: (txRow.receipt_id as string | null) ?? null,
        receipt_source: receiptSource,
        coverage_year_be: coverageYearBe,
      };
    }
  }

  const members: MemberOption[] = (membersRes.data ?? [])
    .map((m) => ({
      id: m.id as string,
      member_no: (m.member_no as string | null) ?? null,
      full_name: [m.prefix, m.first_name, m.last_name]
        .map((s) => String(s ?? '').trim())
        .filter(Boolean)
        .join(' '),
      status: String(m.status ?? ''),
    }))
    .sort((a, b) => {
      const cmp = compareMemberNo(a.member_no, b.member_no);
      return cmp !== 0 ? cmp : a.full_name.localeCompare(b.full_name, 'th');
    });

  const initialMode: TxMode = isTxMode(sp.type?.toUpperCase())
    ? (sp.type!.toUpperCase() as TxMode)
    : 'RECEIVE';

  const todayIso = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
  }).format(new Date());

  return (
    <main
      style={ctx.cssVars}
      className="min-h-screen bg-[var(--assoc-bg)] text-[var(--assoc-text,#FFFFFF)]"
    >
    <div className="mx-auto max-w-6xl space-y-4 px-4 py-6">
        <FinanceSubNav
          slug={ctx.association.slug}
          active="transactions-new"
          role={roleStr}
        />
        <FinanceTxFormClient
          slug={ctx.association.slug}
          associationName={ctx.association.name_th}
          currentRole={roleStr}
          canEdit={canEdit}
          todayIso={todayIso}
          fiscalYearStartMonth={Number(assocRes.data?.fiscal_year_start_month ?? 1)}
          openingDate={openingDate}
          lastClosedDate={lastClosedDate}
          funds={(fundsRes.data ?? []) as FundTypeOption[]}
          categories={(catsRes.data ?? []) as FinanceCategoryOption[]}
          bankAccounts={(banksRes.data ?? []) as BankAccountRow[]}
          events={(eventsRes.data ?? []) as EventOption[]}
          members={members}
          initialMode={initialMode}
          initialDraft={initialDraft}
        />
      </div>
    </main>
  );
}