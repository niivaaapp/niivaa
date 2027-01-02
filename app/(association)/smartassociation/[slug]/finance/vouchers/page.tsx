// app/(association)/smartassociation/[slug]/finance/vouchers/page.tsx
import Link from 'next/link';
import { ArrowLeft, FileText } from 'lucide-react';
import { FinanceVouchersClient } from '@/components/association/FinanceVouchersClient';
import { FinanceSubNav } from '@/components/association/FinanceSubNav';
import type {
  BankAccountRow,
  FinanceCategoryOption,
  FundTypeOption,
} from '@/lib/association/finance-settings-types';
import {
  VOUCHER_DRAFT_ROLES,
  VOUCHER_POST_ROLES,
  VOUCHER_VIEW_ROLES,
  type VoucherListItemDTO,
} from '@/lib/association/finance-voucher-types';
import type { EventOption, TxStatus } from '@/lib/association/finance-tx-types';
import { createAssocAdminClient } from '@/lib/association/supabase-admin';
import { requireAssociationTenant } from '@/lib/association/tenant';

export const dynamic = 'force-dynamic';

function ErrorBox({ message }: { message: string }) {
  return (
    <main className="min-h-screen bg-[#0a1128] px-4 py-12 text-white">
      <div className="mx-auto max-w-lg rounded-2xl border border-amber-400/60 bg-[#002B49] p-6">
        <h1 className="text-lg font-bold text-amber-200">
          ไม่สามารถโหลดทะเบียนใบสำคัญจ่ายได้
        </h1>
        <p className="mt-2 text-sm text-slate-200">{message}</p>
      </div>
    </main>
  );
}

export default async function FinanceVouchersPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const ctx = await requireAssociationTenant(slug);
  const roleStr = String(ctx.role);
  const canView = (VOUCHER_VIEW_ROLES as readonly string[]).includes(roleStr);
  const canDraft = (VOUCHER_DRAFT_ROLES as readonly string[]).includes(roleStr);
  const canPost = (VOUCHER_POST_ROLES as readonly string[]).includes(roleStr);

  if (!canView) {
    return (
      <main
        style={ctx.cssVars}
        className="min-h-screen bg-[var(--assoc-bg)] px-4 py-12 text-[var(--assoc-text,#FFFFFF)]"
      >
        <div className="mx-auto max-w-lg space-y-4 rounded-2xl border border-amber-400/60 bg-[#002B49] p-6 text-white">
          <div className="flex items-center gap-2 text-amber-200">
            <FileText className="h-6 w-6 shrink-0" />
            <h1 className="text-lg font-bold">ไม่มีสิทธิ์เปิดดูทะเบียนใบสำคัญจ่าย</h1>
          </div>
          <p className="text-sm text-slate-200">
            บทบาท <strong>{roleStr}</strong> ไม่ได้รับอนุญาตให้เปิดดูใบสำคัญจ่ายของสมาคม
          </p>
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

  const [assocRes, fundsRes, catsRes, banksRes, eventsRes, vouchersRes] =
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
        .from('association_events')
        .select('id, title, start_date')
        .eq('association_id', assocId)
        .order('start_date', { ascending: false })
        .limit(100),
      adminDb
        .from('payment_vouchers')
        .select(
          'id, voucher_no, voucher_date, fiscal_year_be, voucher_type, fund_type_id, bank_account_id, finance_category_id, event_id, payee_name, amount, description, is_recurring, attachment_url, approved_at, status, cancel_reason'
        )
        .eq('association_id', assocId)
        .order('voucher_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(1000),
    ]);

  const firstErr =
    assocRes.error ||
    fundsRes.error ||
    catsRes.error ||
    banksRes.error ||
    eventsRes.error ||
    vouchersRes.error;
  if (firstErr) return <ErrorBox message={firstErr.message} />;

  const voucherRows = vouchersRes.data ?? [];
  const voucherIds = voucherRows.map((v) => String(v.id));

  // ดึงเลขรายการบัญชีที่ผูกไว้ (chunk ละ 100 กัน URL ยาว)
  const txMap = new Map<string, { id: string; tx_no: string | null; status: TxStatus }>();
  for (let i = 0; i < voucherIds.length; i += 100) {
    const batch = voucherIds.slice(i, i + 100);
    const { data: txs } = await adminDb
      .from('financial_transactions')
      .select('id, voucher_id, tx_no, status')
      .eq('association_id', assocId)
      .in('voucher_id', batch);
    for (const tx of txs ?? []) {
      if (tx.voucher_id) {
        txMap.set(String(tx.voucher_id), {
          id: String(tx.id),
          tx_no: (tx.tx_no as string | null) ?? null,
          status: String(tx.status) as TxStatus,
        });
      }
    }
  }

  const initialItems: VoucherListItemDTO[] = voucherRows.map((v) => {
    const vid = String(v.id);
    const linked = txMap.get(vid);
    return {
      id: vid,
      voucher_no: (v.voucher_no as string | null) ?? null,
      voucher_date: String(v.voucher_date).slice(0, 10),
      fiscal_year_be: Number(v.fiscal_year_be),
      voucher_type: String(v.voucher_type ?? 'PAYMENT'),
      fund_type_id: String(v.fund_type_id),
      bank_account_id: (v.bank_account_id as string | null) ?? null,
      finance_category_id: (v.finance_category_id as string | null) ?? null,
      event_id: (v.event_id as string | null) ?? null,
      payee_name: String(v.payee_name ?? ''),
      amount: Number(v.amount ?? 0),
      description: String(v.description ?? ''),
      is_recurring: Boolean(v.is_recurring),
      attachment_url: (v.attachment_url as string | null) ?? null,
      approved_at: (v.approved_at as string | null) ?? null,
      status: String(v.status) as TxStatus,
      cancel_reason: (v.cancel_reason as string | null) ?? null,
      linked_tx_id: linked?.id ?? null,
      linked_tx_no: linked?.tx_no ?? null,
      linked_tx_status: linked?.status ?? null,
    };
  });

  const todayIso = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
  }).format(new Date());

  return (
    <main
      style={ctx.cssVars}
      className="min-h-screen bg-[var(--assoc-bg)] text-[var(--assoc-text,#FFFFFF)]"
    >
      <div className="mx-auto max-w-7xl px-4 py-6">
         <FinanceSubNav
          slug={ctx.association.slug}
          active="vouchers"
          role={roleStr}
        />
        <FinanceVouchersClient
          slug={ctx.association.slug}
          associationName={ctx.association.name_th}
          currentRole={roleStr}
          canDraft={canDraft}
          canPost={canPost}
          todayIso={todayIso}
          fiscalYearStartMonth={Number(assocRes.data?.fiscal_year_start_month ?? 1)}
          funds={(fundsRes.data ?? []) as FundTypeOption[]}
          categories={(catsRes.data ?? []) as FinanceCategoryOption[]}
          bankAccounts={(banksRes.data ?? []) as BankAccountRow[]}
          events={(eventsRes.data ?? []) as EventOption[]}
          initialItems={initialItems}
        />
      </div>
    </main>
  );
}