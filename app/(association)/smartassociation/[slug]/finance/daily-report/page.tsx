// app/(association)/smartassociation/[slug]/finance/daily-report/page.tsx
import Link from 'next/link';
import { ArrowLeft, Scale } from 'lucide-react';
import { FinanceDailyReportClient } from '@/components/association/FinanceDailyReportClient';
import { FinanceSubNav } from '@/components/association/FinanceSubNav';
import { computeDailyReportSnapshot } from '@/lib/association/finance-ledger-engine';
import {
  FINANCE_EDIT_ROLES,
  FINANCE_VIEW_ROLES,
} from '@/lib/association/finance-settings-types';
import { createAssocAdminClient } from '@/lib/association/supabase-admin';
import { requireAssociationTenant } from '@/lib/association/tenant';

export const dynamic = 'force-dynamic';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function ErrorBox({ message }: { message: string }) {
  return (
    <main className="min-h-screen bg-[#0a1128] px-4 py-12 text-white">
      <div className="mx-auto max-w-lg rounded-2xl border border-amber-400/60 bg-[#002B49] p-6">
        <h1 className="text-lg font-bold text-amber-200">
          ไม่สามารถโหลดรายงานเงินคงเหลือประจำวันได้
        </h1>
        <p className="mt-2 text-sm text-slate-200">{message}</p>
      </div>
    </main>
  );
}

export default async function FinanceDailyReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ date?: string }>;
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
        className="min-h-screen bg-[var(--assoc-bg)] px-4 py-12 text-white"
      >
        <div className="mx-auto max-w-lg space-y-4 rounded-2xl border border-amber-400/60 bg-[#002B49] p-6">
          <div className="flex items-center gap-2 text-amber-200">
            <Scale className="h-6 w-6" />
            <h1 className="text-lg font-bold">ไม่มีสิทธิ์เปิดดูรายงานเงินคงเหลือประจำวัน</h1>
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

  const todayIso = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
  }).format(new Date());
  const targetDate = sp.date && DATE_RE.test(sp.date) ? sp.date : todayIso;

  const adminDb = createAssocAdminClient();
  const assocId = ctx.association.id;

  const [assocRes, recentRes] = await Promise.all([
    adminDb
      .from('associations')
      .select('fiscal_year_start_month')
      .eq('id', assocId)
      .maybeSingle(),
    adminDb
      .from('daily_balance_reports')
      .select(
        'id, report_date, fiscal_year_be, cash_balance, bank_balance, loan_balance, total_balance, status'
      )
      .eq('association_id', assocId)
      .eq('is_opening_balance', false)
      .neq('status', 'CANCELLED')
      .order('report_date', { ascending: false })
      .limit(15),
  ]);

  let snapshot;
  try {
    snapshot = await computeDailyReportSnapshot(
      adminDb,
      assocId,
      targetDate,
      Number(assocRes.data?.fiscal_year_start_month ?? 1)
    );
  } catch (err) {
    return (
      <ErrorBox
        message={err instanceof Error ? err.message : 'คำนวณรายงานประจำวันไม่สำเร็จ'}
      />
    );
  }

  const recentReports = (recentRes.data ?? []).map((r) => ({
    id: String(r.id),
    report_date: String(r.report_date).slice(0, 10),
    fiscal_year_be: Number(r.fiscal_year_be),
    cash_balance: Number(r.cash_balance ?? 0),
    bank_balance: Number(r.bank_balance ?? 0),
    loan_balance: Number(r.loan_balance ?? 0),
    total_balance: Number(r.total_balance ?? 0),
    status: String(r.status),
  }));

  return (
    <main
      style={ctx.cssVars}
      className="min-h-screen bg-[var(--assoc-bg)] text-[var(--assoc-text,#FFFFFF)]"
    >
      <div className="mx-auto max-w-7xl px-4 py-6">
         <FinanceSubNav
          slug={ctx.association.slug}
          active="daily-report"
          role={roleStr}
        />
        <FinanceDailyReportClient
          slug={ctx.association.slug}
          associationName={ctx.association.name_th}
          currentRole={roleStr}
          canEdit={canEdit}
          snapshot={snapshot}
          recentReports={recentReports}
        />
      </div>
    </main>
  );
}