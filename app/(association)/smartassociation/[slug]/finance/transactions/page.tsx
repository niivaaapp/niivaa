// app/(association)/smartassociation/[slug]/finance/transactions/page.tsx
import Link from 'next/link';
import { ArrowLeft, FileText } from 'lucide-react';
import { FinanceTxListClient } from '@/components/association/FinanceTxListClient';
import { FinanceSubNav } from '@/components/association/FinanceSubNav';
import {
  calcFiscalYearBE,
  FINANCE_EDIT_ROLES,
  FINANCE_VIEW_ROLES,
  type BankAccountRow,
  type FinanceCategoryOption,
  type FundTypeOption,
} from '@/lib/association/finance-settings-types';
import {
  inferTxMode,
  type AdjustmentDirection,
  type DbTxType,
  type PaymentMethod,
  type TxListItemDTO,
  type TxStatus,
} from '@/lib/association/finance-tx-types';
import { createAssocAdminClient } from '@/lib/association/supabase-admin';
import { requireAssociationTenant } from '@/lib/association/tenant';

export const dynamic = 'force-dynamic';

function ErrorBox({ message }: { message: string }) {
  return (
    <main className="min-h-screen bg-[#0a1128] px-4 py-12 text-white">
      <div className="mx-auto max-w-lg rounded-2xl border border-amber-400/60 bg-[#002B49] p-6">
        <h1 className="text-lg font-bold text-amber-200">
          ไม่สามารถโหลดทะเบียนรายการรับ–จ่ายได้
        </h1>
        <p className="mt-2 text-sm text-slate-200">{message}</p>
      </div>
    </main>
  );
}

export default async function FinanceTransactionsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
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
            <h1 className="text-lg font-bold">ไม่มีสิทธิ์เปิดดูทะเบียนรายการรับ–จ่าย</h1>
          </div>
          <p className="text-sm text-slate-200">
            บทบาท <strong>{roleStr}</strong> ไม่ได้รับอนุญาตให้เปิดดูรายการบัญชีของสมาคม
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

  const [assocRes, fundsRes, catsRes, banksRes, txRes] = await Promise.all([
    adminDb
      .from('associations')
      .select('fiscal_year_start_month')
      .eq('id', assocId)
      .maybeSingle(),
    adminDb
      .from('association_fund_types')
      .select('id, code, name_th, fund_category, is_restricted, is_active, sort_order')
      .eq('association_id', assocId)
      .order('sort_order', { ascending: true }),
    adminDb
      .from('finance_categories')
      .select('id, direction, category_group, code, name_th, is_active, sort_order')
      .eq('association_id', assocId)
      .order('sort_order', { ascending: true }),
    adminDb
      .from('bank_accounts')
      .select(
        'id, bank_code, account_name, account_no, branch_name, account_type, fund_type_id, promptpay_id, is_default, is_active'
      )
      .eq('association_id', assocId)
      .order('is_default', { ascending: false }),
    adminDb
      .from('financial_transactions')
      .select(
        'id, fiscal_year_be, tx_date, tx_no, tx_type, fund_type_id, counter_fund_type_id, finance_category_id, bank_account_id, counter_account_id, adjustment_direction, amount, description, payee_or_payer, payment_method, reference_no, event_id, member_id, receipt_id, attachment_url, status, cancel_reason, cancelled_at, created_at'
      )
      .eq('association_id', assocId)
      .order('tx_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(1000),
  ]);

  const firstErr =
    assocRes.error || fundsRes.error || catsRes.error || banksRes.error || txRes.error;
  if (firstErr) return <ErrorBox message={firstErr.message} />;

  const txRows = txRes.data ?? [];

  // ดึงเลขใบเสร็จแยกเป็น chunk ทีละ 100 เพื่อกัน URL ยาวเกินใน PostgREST
  const receiptIds = Array.from(
    new Set(
      txRows
        .map((t) => (t.receipt_id as string | null) ?? null)
        .filter((id): id is string => Boolean(id))
    )
  );
  const receiptMap = new Map<string, { receipt_no: string | null; status: string }>();
  for (let i = 0; i < receiptIds.length; i += 100) {
    const batch = receiptIds.slice(i, i + 100);
    const { data: rcs } = await adminDb
      .from('receipts')
      .select('id, receipt_no, status')
      .eq('association_id', assocId)
      .in('id', batch);
    for (const rc of rcs ?? []) {
      receiptMap.set(String(rc.id), {
        receipt_no: (rc.receipt_no as string | null) ?? null,
        status: String(rc.status ?? ''),
      });
    }
  }

  const initialItems: TxListItemDTO[] = txRows.map((row) => {
    const rc = row.receipt_id ? receiptMap.get(String(row.receipt_id)) : undefined;
    return {
      id: String(row.id),
      fiscal_year_be: Number(row.fiscal_year_be),
      tx_date: String(row.tx_date).slice(0, 10),
      tx_no: (row.tx_no as string | null) ?? null,
      tx_type: String(row.tx_type) as DbTxType,
      tx_mode: inferTxMode({
        tx_type: String(row.tx_type),
        bank_account_id: (row.bank_account_id as string | null) ?? null,
        counter_account_id: (row.counter_account_id as string | null) ?? null,
      }),
      fund_type_id: String(row.fund_type_id),
      counter_fund_type_id: (row.counter_fund_type_id as string | null) ?? null,
      finance_category_id: (row.finance_category_id as string | null) ?? null,
      bank_account_id: (row.bank_account_id as string | null) ?? null,
      counter_account_id: (row.counter_account_id as string | null) ?? null,
      adjustment_direction:
        (row.adjustment_direction as AdjustmentDirection | null) ?? null,
      amount: Number(row.amount ?? 0),
      description: String(row.description ?? ''),
      payee_or_payer: (row.payee_or_payer as string | null) ?? null,
      payment_method: (row.payment_method as PaymentMethod | null) ?? null,
      reference_no: (row.reference_no as string | null) ?? null,
      event_id: (row.event_id as string | null) ?? null,
      member_id: (row.member_id as string | null) ?? null,
      receipt_id: (row.receipt_id as string | null) ?? null,
      receipt_no: rc?.receipt_no ?? null,
      receipt_status: rc?.status ?? null,
      attachment_url: (row.attachment_url as string | null) ?? null,
      status: String(row.status) as TxStatus,
      cancel_reason: (row.cancel_reason as string | null) ?? null,
      cancelled_at: (row.cancelled_at as string | null) ?? null,
      created_at: String(row.created_at),
    };
  });

  const todayIso = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
  }).format(new Date());
  const defaultFiscalYearBe = calcFiscalYearBE(
    todayIso,
    Number(assocRes.data?.fiscal_year_start_month ?? 1)
  );

  return (
    <main
      style={ctx.cssVars}
      className="min-h-screen bg-[var(--assoc-bg)] text-[var(--assoc-text,#FFFFFF)]"
    >
      <div className="mx-auto max-w-7xl px-4 py-6">
         <FinanceSubNav
          slug={ctx.association.slug}
          active="transactions"
          role={roleStr}
        />
        <FinanceTxListClient
          slug={ctx.association.slug}
          associationName={ctx.association.name_th}
          currentRole={roleStr}
          canEdit={canEdit}
          defaultFiscalYearBe={defaultFiscalYearBe}
          funds={(fundsRes.data ?? []) as FundTypeOption[]}
          categories={(catsRes.data ?? []) as FinanceCategoryOption[]}
          bankAccounts={(banksRes.data ?? []) as BankAccountRow[]}
          initialItems={initialItems}
        />
      </div>
    </main>
  );
}