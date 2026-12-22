// app/(association)/smartassociation/finance/categories/page.tsx
import { redirect } from 'next/navigation';
import { createClient } from '@/utils/supabase/server';
import {
  FinanceCategoriesManager,
  type FinanceCategoryRow,
} from '@/components/association/FinanceCategoriesManager';
import { buildThemeCssVars } from '@/lib/association/theme-utils';
import {
  THEME_PRESETS,
  type AssocRole,
  type LogoBgMode,
} from '@/lib/association/theme-presets';

export const dynamic = 'force-dynamic';

function ErrorBox({ message }: { message: string }) {
  return (
    <main className="min-h-screen bg-[#0a1128] px-4 py-12 text-white">
      <div className="mx-auto max-w-lg rounded-2xl border border-amber-400/60 bg-[#002B49] p-6">
        <h1 className="text-lg font-bold text-amber-200">
          ไม่สามารถโหลดหมวดรายรับ–รายจ่ายได้
        </h1>
        <p className="mt-2 text-sm text-slate-200">{message}</p>
      </div>
    </main>
  );
}

export default async function FinanceCategoriesPage() {
  const supabase = await createClient();
  const { data: userRes, error: authErr } = await supabase.auth.getUser();
  if (authErr || !userRes.user) redirect('/login');

  const db = supabase.schema('assoc');
  const { data: membership, error: memErr } = await db
    .from('association_memberships')
    .select('association_id, role')
    .eq('user_id', userRes.user.id)
    .eq('is_active', true)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (memErr) return <ErrorBox message={memErr.message} />;
  if (!membership?.association_id) redirect('/smartassociation/onboarding');

  const role = membership.role as AssocRole;
  if (role === 'MEMBER') redirect('/smartassociation/dashboard');

  const [assocRes, themeRes, catRes] = await Promise.all([
    db
      .from('associations')
      .select(
        'id, name_th, logo_url, logo_bg_mode, entry_fee_label, dues_label, annual_dues_rate, tracking_start_year_be, tracking_start_date, welfare_terms_note, onboarding_completed_at'
      )
      .eq('id', membership.association_id)
      .maybeSingle(),
    db
      .from('association_themes')
      .select('bg_primary, bg_modal, border_accent, btn_primary')
      .eq('association_id', membership.association_id)
      .maybeSingle(),
    db
      .from('finance_categories')
      .select(
        'id, direction, category_group, code, name_th, description, is_system, is_active, sort_order'
      )
      .eq('association_id', membership.association_id)
      .order('sort_order', { ascending: true })
      .order('name_th', { ascending: true }),
  ]);

  if (assocRes.error) return <ErrorBox message={assocRes.error.message} />;
  if (themeRes.error) return <ErrorBox message={themeRes.error.message} />;
  if (catRes.error) return <ErrorBox message={catRes.error.message} />;

  const assoc = assocRes.data;
  if (!assoc || !assoc.onboarding_completed_at) {
    redirect('/smartassociation/onboarding');
  }

  const fallback = THEME_PRESETS[0];
  const theme = {
    bgPrimary: themeRes.data?.bg_primary || fallback.bgPrimary,
    bgModal: themeRes.data?.bg_modal || fallback.bgModal,
    borderAccent: themeRes.data?.border_accent || fallback.borderAccent,
    btnPrimary: themeRes.data?.btn_primary || fallback.btnPrimary,
  };
  const cssVars = buildThemeCssVars(theme);

  return (
    <main style={cssVars} className="min-h-screen bg-[var(--assoc-bg)] text-white">
      <div className="mx-auto max-w-5xl px-4 py-6">
        <FinanceCategoriesManager
          association={{
            id: assoc.id,
            name_th: assoc.name_th,
            logo_url: assoc.logo_url,
            logo_bg_mode: (assoc.logo_bg_mode ?? 'WHITE_CIRCLE') as LogoBgMode,
            entry_fee_label: assoc.entry_fee_label || 'ค่าธรรมเนียมแรกเข้า',
            dues_label: assoc.dues_label || 'ค่าบำรุงสมาคม',
            annual_dues_rate: assoc.annual_dues_rate ?? 0,
            tracking_start_year_be: assoc.tracking_start_year_be ?? null,
            tracking_start_date: assoc.tracking_start_date ?? null,
            welfare_terms_note: assoc.welfare_terms_note ?? null,
          }}
          theme={theme}
          categories={(catRes.data ?? []) as unknown as FinanceCategoryRow[]}
          role={role}
        />
      </div>
    </main>
  );
}