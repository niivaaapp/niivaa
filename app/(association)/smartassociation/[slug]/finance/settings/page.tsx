// app/(association)/smartassociation/[slug]/finance/settings/page.tsx
import Link from 'next/link';
import { FinanceSubNav } from '@/components/association/FinanceSubNav';
import { ArrowLeft, Settings } from 'lucide-react';
import { FinanceSettingsClient } from '@/components/association/FinanceSettingsClient';
import {
  FINANCE_EDIT_ROLES,
  FINANCE_VIEW_ROLES,
  type AssociationFinancePolicy,
  type BankAccountRow,
  type CancelledOpeningSummary,
  type FeePlanRow,
  type FeeScheduleRow,
  type FinanceCategoryOption,
  type FundTypeOption,
  type OpeningBalanceDTO,
  type PublicBankAccountRow,
} from '@/lib/association/finance-settings-types';
import { createAssocAdminClient } from '@/lib/association/supabase-admin';
import { requireAssociationTenant } from '@/lib/association/tenant';

export const dynamic = 'force-dynamic';

function ErrorBox({ message }: { message: string }) {
  return (
    <main className="min-h-screen bg-[#0a1128] px-4 py-12 text-white">
      <div className="mx-auto max-w-lg rounded-2xl border border-amber-400/60 bg-[#002B49] p-6">
        <h1 className="text-lg font-bold text-amber-200">
          ไม่สามารถโหลดหน้าตั้งค่าการเงินได้
        </h1>
        <p className="mt-2 text-sm text-slate-200">{message}</p>
      </div>
    </main>
  );
}

export default async function FinanceSettingsPage({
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
            <Settings className="h-6 w-6 shrink-0" />
            <h1 className="text-lg font-bold">ไม่มีสิทธิ์เปิดหน้าตั้งค่าการเงิน</h1>
          </div>
          <p className="text-sm text-slate-200">
            บทบาท <strong>{roleStr}</strong> ไม่ได้รับอนุญาตให้เปิดดูบัญชีธนาคารและยอดยกมาของสมาคม
            (แก้ไข: ADMIN, TREASURER • ดูอย่างเดียว: PRESIDENT, SECRETARY, AUDITOR)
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

  const [
    assocRes,
    fundsRes,
    catsRes,
    banksRes,
    pubBanksRes,
    plansRes,
    schedsRes,
    openingsRes,
  ] = await Promise.all([
    adminDb
      .from('associations')
      .select(
        'fiscal_year_start_month, entry_fee_label, dues_label, annual_dues_rate, tracking_start_year_be, tracking_start_date, default_digit_mode'
      )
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
      .from('association_bank_accounts')
      .select(
        'id, account_code, account_label, bank_code, bank_name_th, account_name_th, account_number, account_number_digits, promptpay_id, purpose_scope, allowed_item_codes, is_default_for_scope, is_active, sort_order, notes, ledger_bank_account_id'
      )
      .eq('association_id', assocId)
      .order('sort_order', { ascending: true })
      .order('account_code', { ascending: true }),
    adminDb
      .from('fee_plans')
      .select('id, name_th, member_type, amount, billing_cycle, fund_type_id, is_active')
      .eq('association_id', assocId)
      .order('created_at', { ascending: true }),
    adminDb
      .from('fee_schedules')
      .select(
        'id, fiscal_year_be, item_code, item_label_th, amount, is_once_per_member, category_id, bank_account_id, is_active, sort_order'
      )
      .eq('association_id', assocId)
      .order('fiscal_year_be', { ascending: false })
      .order('sort_order', { ascending: true }),
    adminDb
      .from('daily_balance_reports')
      .select(
        'id, report_date, fiscal_year_be, cash_balance, bank_balance, loan_balance, total_balance, note, status, cancel_reason, cancelled_at, updated_at'
      )
      .eq('association_id', assocId)
      .eq('is_opening_balance', true)
      .order('created_at', { ascending: false }),
  ]);

  const firstErr =
    assocRes.error ||
    fundsRes.error ||
    catsRes.error ||
    banksRes.error ||
    pubBanksRes.error ||
    plansRes.error ||
    schedsRes.error ||
    openingsRes.error;
  if (firstErr) return <ErrorBox message={firstErr.message} />;

  const openings = openingsRes.data ?? [];
  const activeOpeningRow = openings.find((r) => r.status !== 'CANCELLED') ?? null;

  const cancelledOpenings: CancelledOpeningSummary[] = openings
    .filter((r) => r.status === 'CANCELLED')
    .slice(0, 10)
    .map((r) => ({
      id: r.id as string,
      report_date: String(r.report_date),
      fiscal_year_be: Number(r.fiscal_year_be),
      total_balance: Number(r.total_balance ?? 0),
      cancel_reason: (r.cancel_reason as string | null) ?? null,
      cancelled_at: (r.cancelled_at as string | null) ?? null,
    }));

  let openingReport: OpeningBalanceDTO | null = null;
  if (activeOpeningRow) {
    const [flRes, alRes] = await Promise.all([
      adminDb
        .from('daily_balance_fund_lines')
        .select('fund_type_id, opening_balance, note')
        .eq('association_id', assocId)
        .eq('report_id', activeOpeningRow.id),
      adminDb
        .from('daily_balance_account_lines')
        .select('bank_account_id, opening_balance, passbook_balance, note')
        .eq('association_id', assocId)
        .eq('report_id', activeOpeningRow.id),
    ]);
    if (flRes.error) return <ErrorBox message={flRes.error.message} />;
    if (alRes.error) return <ErrorBox message={alRes.error.message} />;

    openingReport = {
      id: activeOpeningRow.id as string,
      report_date: String(activeOpeningRow.report_date),
      fiscal_year_be: Number(activeOpeningRow.fiscal_year_be),
      cash_balance: Number(activeOpeningRow.cash_balance ?? 0),
      bank_balance: Number(activeOpeningRow.bank_balance ?? 0),
      loan_balance: Number(activeOpeningRow.loan_balance ?? 0),
      total_balance: Number(activeOpeningRow.total_balance ?? 0),
      note: (activeOpeningRow.note as string | null) ?? null,
      status: activeOpeningRow.status as 'DRAFT' | 'POSTED' | 'CANCELLED',
      updated_at: String(activeOpeningRow.updated_at),
      fundLines: (flRes.data ?? []).map((f) => ({
        fund_type_id: String(f.fund_type_id),
        opening_balance: Number(f.opening_balance ?? 0),
        note: (f.note as string | null) ?? null,
      })),
      accountLines: (alRes.data ?? []).map((a) => ({
        bank_account_id: (a.bank_account_id as string | null) ?? null,
        opening_balance: Number(a.opening_balance ?? 0),
        passbook_balance:
          a.passbook_balance !== null && a.passbook_balance !== undefined
            ? Number(a.passbook_balance)
            : null,
        note: (a.note as string | null) ?? null,
      })),
    };
  }

  const policy: AssociationFinancePolicy = {
    fiscal_year_start_month: Number(assocRes.data?.fiscal_year_start_month ?? 1),
    entry_fee_label: (assocRes.data?.entry_fee_label as string | null) ?? null,
    dues_label: (assocRes.data?.dues_label as string | null) ?? null,
    annual_dues_rate:
      assocRes.data?.annual_dues_rate !== null &&
      assocRes.data?.annual_dues_rate !== undefined
        ? Number(assocRes.data.annual_dues_rate)
        : null,
    tracking_start_year_be:
      assocRes.data?.tracking_start_year_be !== null &&
      assocRes.data?.tracking_start_year_be !== undefined
        ? Number(assocRes.data.tracking_start_year_be)
        : null,
    tracking_start_date: (assocRes.data?.tracking_start_date as string | null) ?? null,
    default_digit_mode: (assocRes.data?.default_digit_mode as string | null) ?? null,
  };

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
          active="settings"
          role={roleStr}
        />

        <FinanceSettingsClient
          slug={ctx.association.slug}
          associationName={ctx.association.name_th}
          currentRole={roleStr}
          canEdit={canEdit}
          todayIso={todayIso}
          policy={policy}
          funds={(fundsRes.data ?? []) as FundTypeOption[]}
          categories={(catsRes.data ?? []) as FinanceCategoryOption[]}
          bankAccounts={(banksRes.data ?? []) as BankAccountRow[]}
          publicBankAccounts={(pubBanksRes.data ?? []) as PublicBankAccountRow[]}
          feePlans={(plansRes.data ?? []).map((p) => ({
            ...(p as Omit<FeePlanRow, 'amount'>),
            amount: Number(p.amount ?? 0),
          }))}
          feeSchedules={(schedsRes.data ?? []).map((s) => ({
            ...(s as Omit<FeeScheduleRow, 'amount'>),
            amount: Number(s.amount ?? 0),
          }))}
          openingReport={openingReport}
          cancelledOpenings={cancelledOpenings}
        />
      </div>
    </main>
  );
}