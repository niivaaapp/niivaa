// app/(association)/smartassociation/members/page.tsx
import { redirect } from 'next/navigation';
import { createClient } from '@/utils/supabase/server';
import {
  MembersManager,
  type BeneficiaryItem,
  type MemberRow,
} from '@/components/association/MembersManager';
import { buildThemeCssVars } from '@/lib/association/theme-utils';
import {
  THEME_PRESETS,
  type AssocRole,
  type LogoBgMode,
} from '@/lib/association/theme-presets';

export const dynamic = 'force-dynamic';

const MEMBER_COLS = [
  'id',
  'member_no',
  'prefix',
  'first_name',
  'last_name',
  'national_id_masked',
  'phone',
  'email',
  'address_line',
  'subdistrict',
  'district',
  'province',
  'postal_code',
  'address_text',
  'birth_date',
  'joined_date',
  'note',
  'status',
  'application_source',
  'created_at',
].join(', ');

const BEN_COLS = [
  'id',
  'member_id',
  'priority',
  'full_name',
  'gender',
  'relationship',
  'relationship_other',
  'phone',
  'address_text',
  'is_deceased',
  'deceased_date',
].join(', ');

function computeNextMemberNo(rows: MemberRow[]): string {
  let maxNum = 0;
  for (const r of rows) {
    const match = (r.member_no ?? '').match(/(\d+)$/);
    if (match) {
      const num = Number(match[1]);
      if (num > maxNum) maxNum = num;
    }
  }
  return String(maxNum + 1).padStart(3, '0');
}

function ErrorBox({ message }: { message: string }) {
  return (
    <main className="min-h-screen bg-[#0a1128] px-4 py-12 text-white">
      <div className="mx-auto max-w-lg rounded-2xl border border-amber-400/60 bg-[#002B49] p-6">
        <h1 className="text-lg font-bold text-amber-200">
          ไม่สามารถโหลดทะเบียนสมาชิกได้
        </h1>
        <p className="mt-2 text-sm text-slate-200">{message}</p>
      </div>
    </main>
  );
}

export default async function AssociationMembersPage() {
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

  const canViewFullNid = ['ADMIN', 'PRESIDENT', 'REGISTRAR', 'TREASURER'].includes(
    role
  );

  const [assocRes, themeRes, membersRes, benRes, sensitiveRes] =
    await Promise.all([
      db
        .from('associations')
        .select(
          'id, slug, name_th, logo_url, logo_bg_mode, dues_label, annual_dues_rate, tracking_start_year_be, onboarding_completed_at'
        )
        .eq('id', membership.association_id)
        .maybeSingle(),
      db
        .from('association_themes')
        .select('bg_primary, bg_modal, border_accent, btn_primary')
        .eq('association_id', membership.association_id)
        .maybeSingle(),
      db
        .from('members')
        .select(MEMBER_COLS)
        .eq('association_id', membership.association_id)
        .order('created_at', { ascending: false }),
      db
        .from('member_beneficiaries')
        .select(BEN_COLS)
        .eq('association_id', membership.association_id)
        .order('priority', { ascending: true }),
      canViewFullNid
        ? db
            .from('member_sensitive_profiles')
            .select('member_id, national_id_full')
            .eq('association_id', membership.association_id)
        : Promise.resolve({ data: [], error: null }),
    ]);

  if (assocRes.error) return <ErrorBox message={assocRes.error.message} />;
  if (themeRes.error) return <ErrorBox message={themeRes.error.message} />;
  if (membersRes.error) return <ErrorBox message={membersRes.error.message} />;
  if (benRes.error) return <ErrorBox message={benRes.error.message} />;

  const assoc = assocRes.data;
  if (!assoc || !assoc.onboarding_completed_at) {
    redirect('/smartassociation/onboarding');
  }

  const memberRows = (membersRes.data ?? []) as unknown as MemberRow[];
  const benRows = (benRes.data ?? []) as unknown as BeneficiaryItem[];

  const sensitiveIdMap: Record<string, string> = {};
  if (!sensitiveRes.error && sensitiveRes.data) {
    for (const row of sensitiveRes.data as Array<{
      member_id: string;
      national_id_full: string;
    }>) {
      sensitiveIdMap[row.member_id] = row.national_id_full;
    }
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
      <div className="mx-auto max-w-6xl px-4 py-6">
        <MembersManager
          association={{
            id: assoc.id,
            slug: assoc.slug,
            name_th: assoc.name_th,
            logo_url: assoc.logo_url,
            logo_bg_mode: (assoc.logo_bg_mode ?? 'WHITE_CIRCLE') as LogoBgMode,
            dues_label: assoc.dues_label || 'ค่าบำรุงสมาคม',
            annual_dues_rate: assoc.annual_dues_rate ?? 0,
            tracking_start_year_be: assoc.tracking_start_year_be ?? null,
          }}
          theme={theme}
          members={memberRows}
          beneficiaries={benRows}
          sensitiveIdMap={sensitiveIdMap}
          role={role}
          suggestedNextMemberNo={computeNextMemberNo(memberRows)}
        />
      </div>
    </main>
  );
}