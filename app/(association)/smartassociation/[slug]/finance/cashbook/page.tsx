// app/(association)/smartassociation/[slug]/finance/cashbook/page.tsx
import Link from 'next/link';
import { ArrowLeft, BookOpen } from 'lucide-react';
import { FinanceCashbookClient } from '@/components/association/FinanceCashbookClient';
import { FinanceSubNav } from '@/components/association/FinanceSubNav';
import { computeCashbookData } from '@/lib/association/finance-ledger-engine';
import { FINANCE_VIEW_ROLES } from '@/lib/association/finance-settings-types';
import { createAssocAdminClient } from '@/lib/association/supabase-admin';
import { requireAssociationTenant } from '@/lib/association/tenant';

export const dynamic = 'force-dynamic';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function ErrorBox({ message }: { message: string }) {
  return (
    <main className="min-h-screen bg-[#0a1128] px-4 py-12 text-white">
      <div className="mx-auto max-w-lg rounded-2xl border border-amber-400/60 bg-[#002B49] p-6">
        <h1 className="text-lg font-bold text-amber-200">
          ไม่สามารถโหลดบัญชีบันทึกรับ–จ่ายได้
        </h1>
        <p className="mt-2 text-sm text-slate-200">{message}</p>
      </div>
    </main>
  );
}

export default async function FinanceCashbookPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    from?: string;
    to?: string;
    fund?: string;
    account?: string;
  }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const ctx = await requireAssociationTenant(slug);
  const roleStr = String(ctx.role);

  if (!(FINANCE_VIEW_ROLES as readonly string[]).includes(roleStr)) {
    return (
      <main
        style={ctx.cssVars}
        className="min-h-screen bg-[var(--assoc-bg)] px-4 py-12 text-white"
      >
        <div className="mx-auto max-w-lg space-y-4 rounded-2xl border border-amber-400/60 bg-[#002B49] p-6">
          <div className="flex items-center gap-2 text-amber-200">
            <BookOpen className="h-6 w-6" />
            <h1 className="text-lg font-bold">ไม่มีสิทธิ์เปิดดูบัญชีบันทึกรับ–จ่าย</h1>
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
  const defaultFrom = `${todayIso.slice(0, 7)}-01`;

  const fromDate = sp.from && DATE_RE.test(sp.from) ? sp.from : defaultFrom;
  const toDate = sp.to && DATE_RE.test(sp.to) ? sp.to : todayIso;
  const fundFilter = sp.fund?.trim() || 'ALL';
  const accountFilter = sp.account?.trim() || 'ALL';

  const adminDb = createAssocAdminClient();
  const assocRes = await adminDb
    .from('associations')
    .select('logo_url, default_digit_mode')
    .eq('id', ctx.association.id)
    .maybeSingle();

  let data;
  try {
    data = await computeCashbookData(adminDb, ctx.association.id, {
      fromDate,
      toDate,
      fundFilter,
      accountFilter,
    });
  } catch (err) {
    return (
      <ErrorBox
        message={err instanceof Error ? err.message : 'คำนวณข้อมูลบัญชีไม่สำเร็จ'}
      />
    );
  }

  return (
    <main
      style={ctx.cssVars}
      className="min-h-screen bg-[var(--assoc-bg)] text-[var(--assoc-text,#FFFFFF)] print:bg-white print:text-[#0a1128]"
    >
      <div className="mx-auto max-w-7xl px-4 py-6 print:max-w-none print:p-0">
         <FinanceSubNav
          slug={ctx.association.slug}
          active="cashbook"
          role={roleStr}
        />
        <FinanceCashbookClient
          slug={ctx.association.slug}
          associationName={ctx.association.name_th}
          logoUrl={(assocRes.data?.logo_url as string | null) ?? null}
          defaultDigitMode={(assocRes.data?.default_digit_mode as string | null) ?? null}
          currentRole={roleStr}
          data={data}
        />
      </div>
    </main>
  );
}