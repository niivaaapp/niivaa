// app/(association)/smartassociation/settings/banners/page.tsx
import { redirect } from 'next/navigation';
import { createClient } from '@/utils/supabase/server';
import {
  BannerStudioManager,
  type BannerRow,
  type EventOption,
} from '@/components/association/BannerStudioManager';
import { buildThemeCssVars } from '@/lib/association/theme-utils';
import {
  THEME_PRESETS,
  type AssocRole,
  type LogoBgMode,
} from '@/lib/association/theme-presets';

export const dynamic = 'force-dynamic';

function BannersErrorState({ message }: { message: string }) {
  return (
    <main className="min-h-screen bg-[#0a1128] px-4 py-12 text-white">
      <div className="mx-auto max-w-lg rounded-2xl border border-amber-400/60 bg-[#002B49] p-6">
        <h1 className="text-lg font-bold text-amber-200">
          ไม่สามารถโหลดข้อมูลแบนเนอร์ได้
        </h1>
        <p className="mt-2 text-sm text-slate-200">{message}</p>
        <p className="mt-3 text-xs text-slate-300">
          กรุณาตรวจสอบการตั้งค่า Exposed schemas (assoc) และสิทธิ์ RLS ใน Supabase
        </p>
      </div>
    </main>
  );
}

const BANNER_COLS = [
  'id',
  'display_zone',
  'mode',
  'template_key',
  'title',
  'subtitle',
  'badge_text',
  'image_url',
  'mobile_image_url',
  'object_position',
  'overlay_opacity',
  'event_id',
  'cta_label',
  'cta_url',
  'start_at',
  'end_at',
  'priority',
  'is_active',
].join(', ');

export default async function AssociationBannersPage() {
  const supabase = await createClient();
  const { data: userRes, error: authError } = await supabase.auth.getUser();
  if (authError || !userRes.user) redirect('/login');

  const db = supabase.schema('assoc');

  const { data: membership, error: membershipErr } = await db
    .from('association_memberships')
    .select('association_id, role')
    .eq('user_id', userRes.user.id)
    .eq('is_active', true)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (membershipErr) {
    return <BannersErrorState message={membershipErr.message} />;
  }
  if (!membership?.association_id) {
    redirect('/smartassociation/onboarding');
  }

  const role = membership.role as AssocRole;
  if (role === 'MEMBER') {
    redirect('/smartassociation/dashboard');
  }

  const [assocRes, themeRes, bannersRes, eventsRes] = await Promise.all([
    db
      .from('associations')
      .select('id, slug, name_th, logo_url, logo_bg_mode, onboarding_completed_at')
      .eq('id', membership.association_id)
      .maybeSingle(),
    db
      .from('association_themes')
      .select('bg_primary, bg_modal, border_accent, btn_primary')
      .eq('association_id', membership.association_id)
      .maybeSingle(),
    db
      .from('association_banners')
      .select(BANNER_COLS)
      .eq('association_id', membership.association_id)
      .order('priority', { ascending: true })
      .order('created_at', { ascending: false }),
    db
      .from('association_events')
      .select('id, title, event_type, start_date, end_date, location, status')
      .eq('association_id', membership.association_id)
      .order('start_date', { ascending: false })
      .limit(20),
  ]);

  if (assocRes.error) return <BannersErrorState message={assocRes.error.message} />;
  if (themeRes.error) return <BannersErrorState message={themeRes.error.message} />;
  if (bannersRes.error) return <BannersErrorState message={bannersRes.error.message} />;
  if (eventsRes.error) return <BannersErrorState message={eventsRes.error.message} />;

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
        <BannerStudioManager
          association={{
            id: assoc.id,
            slug: assoc.slug,
            name_th: assoc.name_th,
            logo_url: assoc.logo_url,
            logo_bg_mode: (assoc.logo_bg_mode ?? 'WHITE_CIRCLE') as LogoBgMode,
          }}
          theme={theme}
          banners={(bannersRes.data ?? []) as unknown as BannerRow[]}
          events={(eventsRes.data ?? []) as EventOption[]}
          role={role}
          serverNowISO={new Date().toISOString()}
        />
      </div>
    </main>
  );
}