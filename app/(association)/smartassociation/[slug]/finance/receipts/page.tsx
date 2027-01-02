// app/(association)/smartassociation/[slug]/finance/receipts/page.tsx
import Link from 'next/link';
import { ArrowLeft, Receipt } from 'lucide-react';
import { FinanceReceiptsClient } from '@/components/association/FinanceReceiptsClient';
import { FinanceSubNav } from '@/components/association/FinanceSubNav';
import {
  calcFiscalYearBE,
  type BankAccountRow,
  type FundTypeOption,
} from '@/lib/association/finance-settings-types';
import {
  RECEIPT_MANAGE_ROLES,
  RECEIPT_VIEW_ROLES,
  type ReceiptListItemDTO,
} from '@/lib/association/finance-receipt-types';
import type {
  PaymentMethod,
  ReceiptSource,
  TxStatus,
} from '@/lib/association/finance-tx-types';
import { createAssocAdminClient } from '@/lib/association/supabase-admin';
import { requireAssociationTenant } from '@/lib/association/tenant';

export const dynamic = 'force-dynamic';

function ErrorBox({ message }: { message: string }) {
  return (
    <main className="min-h-screen bg-[#0a1128] px-4 py-12 text-white">
      <div className="mx-auto max-w-lg rounded-2xl border border-amber-400/60 bg-[#002B49] p-6">
        <h1 className="text-lg font-bold text-amber-200">
          ไม่สามารถโหลดทะเบียนใบเสร็จรับเงินได้
        </h1>
        <p className="mt-2 text-sm text-slate-200">{message}</p>
      </div>
    </main>
  );
}

export default async function FinanceReceiptsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const ctx = await requireAssociationTenant(slug);
  const roleStr = String(ctx.role);
  const canView = (RECEIPT_VIEW_ROLES as readonly string[]).includes(roleStr);
  const canManage = (RECEIPT_MANAGE_ROLES as readonly string[]).includes(roleStr);

  if (!canView) {
    return (
      <main
        style={ctx.cssVars}
        className="min-h-screen bg-[var(--assoc-bg)] px-4 py-12 text-[var(--assoc-text,#FFFFFF)]"
      >
        <div className="mx-auto max-w-lg space-y-4 rounded-2xl border border-amber-400/60 bg-[#002B49] p-6 text-white">
          <div className="flex items-center gap-2 text-amber-200">
            <Receipt className="h-6 w-6 shrink-0" />
            <h1 className="text-lg font-bold">ไม่มีสิทธิ์เปิดดูทะเบียนใบเสร็จรับเงิน</h1>
          </div>
          <p className="text-sm text-slate-200">
            บทบาท <strong>{roleStr}</strong> ไม่ได้รับอนุญาตให้เปิดดูใบเสร็จทั้งหมดของสมาคม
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

  const [assocRes, fundsRes, banksRes, receiptsRes] = await Promise.all([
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
      .from('bank_accounts')
      .select(
        'id, bank_code, account_name, account_no, branch_name, account_type, fund_type_id, promptpay_id, is_default, is_active'
      )
      .eq('association_id', assocId)
      .order('is_default', { ascending: false }),
    adminDb
      .from('receipts')
      .select(
        'id, receipt_no, receipt_date, fiscal_year_be, coverage_year_be, receipt_source, payer_name, member_id, fund_type_id, bank_account_id, total_amount, payment_method, slip_url, slip_ref_trans_id, note, status, cancel_reason, verify_token'
      )
      .eq('association_id', assocId)
      .order('receipt_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(1000),
  ]);

  const firstErr =
    assocRes.error || fundsRes.error || banksRes.error || receiptsRes.error;
  if (firstErr) return <ErrorBox message={firstErr.message} />;

  const rcRows = receiptsRes.data ?? [];
  const receiptIds = rcRows.map((r) => String(r.id));
  const memberIds = Array.from(
    new Set(
      rcRows
        .map((r) => (r.member_id as string | null) ?? null)
        .filter((id): id is string => Boolean(id))
    )
  );

  // ดึงจำนวนรายการย่อย, เลขสมาชิก และรายการบัญชีที่ผูกอยู่ (chunk ละ 100 กัน URL ยาว)
  const itemCountMap = new Map<string, number>();
  const txMap = new Map<string, { id: string; tx_no: string | null; status: TxStatus }>();
  const memberNoMap = new Map<string, string | null>();

  for (let i = 0; i < receiptIds.length; i += 100) {
    const batch = receiptIds.slice(i, i + 100);
    const [itemsRes, txRes] = await Promise.all([
      adminDb
        .from('receipt_items')
        .select('receipt_id')
        .eq('association_id', assocId)
        .in('receipt_id', batch),
      adminDb
        .from('financial_transactions')
        .select('id, receipt_id, tx_no, status')
        .eq('association_id', assocId)
        .in('receipt_id', batch),
    ]);
    for (const row of itemsRes.data ?? []) {
      const k = String(row.receipt_id);
      itemCountMap.set(k, (itemCountMap.get(k) ?? 0) + 1);
    }
    for (const tx of txRes.data ?? []) {
      if (tx.receipt_id) {
        txMap.set(String(tx.receipt_id), {
          id: String(tx.id),
          tx_no: (tx.tx_no as string | null) ?? null,
          status: String(tx.status) as TxStatus,
        });
      }
    }
  }

  for (let i = 0; i < memberIds.length; i += 100) {
    const batch = memberIds.slice(i, i + 100);
    const { data: ms } = await adminDb
      .from('members')
      .select('id, member_no')
      .eq('association_id', assocId)
      .in('id', batch);
    for (const m of ms ?? []) {
      memberNoMap.set(String(m.id), (m.member_no as string | null) ?? null);
    }
  }

  const initialItems: ReceiptListItemDTO[] = rcRows.map((r) => {
    const rid = String(r.id);
    const linked = txMap.get(rid);
    return {
      id: rid,
      receipt_no: (r.receipt_no as string | null) ?? null,
      receipt_date: String(r.receipt_date).slice(0, 10),
      fiscal_year_be: Number(r.fiscal_year_be),
      coverage_year_be:
        r.coverage_year_be !== null && r.coverage_year_be !== undefined
          ? Number(r.coverage_year_be)
          : null,
      receipt_source: String(r.receipt_source) as ReceiptSource,
      payer_name: String(r.payer_name ?? ''),
      member_id: (r.member_id as string | null) ?? null,
      member_no: r.member_id ? memberNoMap.get(String(r.member_id)) ?? null : null,
      fund_type_id: (r.fund_type_id as string | null) ?? null,
      bank_account_id: (r.bank_account_id as string | null) ?? null,
      total_amount: Number(r.total_amount ?? 0),
      payment_method: (r.payment_method as PaymentMethod | null) ?? null,
      slip_url: (r.slip_url as string | null) ?? null,
      slip_ref_trans_id: (r.slip_ref_trans_id as string | null) ?? null,
      note: (r.note as string | null) ?? null,
      status: String(r.status) as TxStatus,
      cancel_reason: (r.cancel_reason as string | null) ?? null,
      verify_token: String(r.verify_token ?? ''),
      item_count: itemCountMap.get(rid) ?? 0,
      linked_tx_id: linked?.id ?? null,
      linked_tx_no: linked?.tx_no ?? null,
      linked_tx_status: linked?.status ?? null,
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
          active="receipts"
          role={roleStr}
        />
        <FinanceReceiptsClient
          slug={ctx.association.slug}
          associationName={ctx.association.name_th}
          currentRole={roleStr}
          canManage={canManage}
          defaultFiscalYearBe={defaultFiscalYearBe}
          funds={(fundsRes.data ?? []) as FundTypeOption[]}
          bankAccounts={(banksRes.data ?? []) as BankAccountRow[]}
          initialItems={initialItems}
        />
      </div>
    </main>
  );
}