// app/(association)/smartassociation/settings/profile/page.tsx
import { redirect } from 'next/navigation';
import { createClient } from '@/utils/supabase/server'; // ปรับพาธให้ตรงกับไฟล์อื่นในโปรเจกต์
import { AssociationSettingsTabs } from '@/components/association/AssociationSettingsTabs';
import { buildThemeCssVars } from '@/lib/association/theme-utils';
import { THEME_PRESETS, type AssocRole } from '@/lib/association/theme-presets';

export default async function AssociationSettingsProfilePage() {
  const supabase = await createClient();
  const { data: userRes } = await supabase.auth.getUser();
  if (!userRes.user) redirect('/login');

  const db = supabase.schema('assoc');

  const { data: membership } = await db
    .from('association_memberships')
    .select('association_id, role')
    .eq('user_id', userRes.user.id)
    .eq('is_active', true)
    .limit(1)
    .maybeSingle();

  if (!membership?.association_id) redirect('/smartassociation/onboarding');

  const role = membership.role as AssocRole;
  if (role === 'MEMBER') redirect('/smartassociation/dashboard');

  const [{ data: assoc }, { data: theme }, { data: boardTerm }] = await Promise.all([
    db.from('associations').select('*').eq('id', membership.association_id).single(),
    db.from('association_themes').select('*').eq('association_id', membership.association_id).maybeSingle(),
    db
      .from('board_terms')
      .select('*')
      .eq('association_id', membership.association_id)
      .eq('is_current', true)
      .maybeSingle(),
  ]);

  if (!assoc) redirect('/smartassociation/onboarding');

  const fallback = THEME_PRESETS[0];
  const cssVars = buildThemeCssVars({
    bgPrimary: theme?.bg_primary ?? fallback.bgPrimary,
    bgModal: theme?.bg_modal ?? fallback.bgModal,
    borderAccent: theme?.border_accent ?? fallback.borderAccent,
    btnPrimary: theme?.btn_primary ?? fallback.btnPrimary,
  });

  return (
    <main style={cssVars} className="min-h-screen bg-[var(--assoc-bg)] text-white">
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-6">
        <AssociationSettingsTabs association={assoc} theme={theme} currentBoard={boardTerm} role={role} />
      </div>
    </main>
  );
}