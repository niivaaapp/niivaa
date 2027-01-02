// app/(association)/smartassociation/[slug]/print/daily-report/[date]/page.tsx
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Scale } from 'lucide-react';
import { DailyReportPrintView } from '@/components/association/DailyReportPrintView';
import { computeDailyReportSnapshot } from '@/lib/association/finance-ledger-engine';
import { FINANCE_VIEW_ROLES } from '@/lib/association/finance-settings-types';
import { createAssocAdminClient } from '@/lib/association/supabase-admin';
import { requireAssociationTenant } from '@/lib/association/tenant';

export const dynamic = 'force-dynamic';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export default async function PrintDailyReportPage({
  params,
}: {
  params: Promise<{ slug: string; date: string }>;
}) {
  const { slug, date } = await params;
  if (!DATE_RE.test(date)) notFound();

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
            <Scale className="h-6 w-6" />
            <h1 className="text-lg font-bold">ไม่มีสิทธิ์พิมพ์รายงานเงินคงเหลือประจำวัน</h1>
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

  const [assocRes, boardRes] = await Promise.all([
    adminDb
      .from('associations')
      .select('name_th, assoc_type, logo_url, seal_image_url, fiscal_year_start_month, default_digit_mode')
      .eq('id', assocId)
      .maybeSingle(),
    adminDb
      .from('board_terms')
      .select('treasurer_name, treasurer_sig_url, president_name, president_sig_url')
      .eq('association_id', assocId)
      .eq('is_current', true)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const snapshot = await computeDailyReportSnapshot(
    adminDb,
    assocId,
    date,
    Number(assocRes.data?.fiscal_year_start_month ?? 1)
  );

  return (
    <DailyReportPrintView
      slug={ctx.association.slug}
      association={{
        name_th: assocRes.data?.name_th || ctx.association.name_th,
        assoc_type: (assocRes.data?.assoc_type as string | null) ?? null,
        logo_url: (assocRes.data?.logo_url as string | null) ?? null,
        seal_image_url: (assocRes.data?.seal_image_url as string | null) ?? null,
        default_digit_mode: (assocRes.data?.default_digit_mode as string | null) ?? null,
      }}
      signatories={{
        treasurer_name: (boardRes.data?.treasurer_name as string | null) ?? null,
        treasurer_sig_url: (boardRes.data?.treasurer_sig_url as string | null) ?? null,
        president_name: (boardRes.data?.president_name as string | null) ?? null,
        president_sig_url: (boardRes.data?.president_sig_url as string | null) ?? null,
      }}
      snapshot={snapshot}
    />
  );
}