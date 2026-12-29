// app/(association)/smartassociation/[slug]/members/page.tsx
import {
  MembersManager,
  type BeneficiaryItem,
  type MemberRow,
} from '@/components/association/MembersManager';
import { requireAssociationTenant } from '@/lib/association/tenant';
import type { LogoBgMode } from '@/lib/association/theme-presets';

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

export default async function AssociationMembersPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const ctx = await requireAssociationTenant(slug);
  const { db, role } = ctx;
  const assocId = ctx.association.id;

  const canViewFullNid = ['ADMIN', 'PRESIDENT', 'REGISTRAR', 'TREASURER'].includes(
    role
  );

  const [assocRes, membersRes, benRes, sensitiveRes] = await Promise.all([
    db
      .from('associations')
      .select(
        'id, slug, name_th, logo_url, logo_bg_mode, dues_label, annual_dues_rate, tracking_start_year_be'
      )
      .eq('id', assocId)
      .maybeSingle(),
    db
      .from('members')
      .select(MEMBER_COLS)
      .eq('association_id', assocId)
      .order('created_at', { ascending: false }),
    db
      .from('member_beneficiaries')
      .select(BEN_COLS)
      .eq('association_id', assocId)
      .order('priority', { ascending: true }),
    canViewFullNid
      ? db
          .from('member_sensitive_profiles')
          .select('member_id, national_id_full')
          .eq('association_id', assocId)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (assocRes.error) return <ErrorBox message={assocRes.error.message} />;
  if (!assocRes.data) return <ErrorBox message="ไม่พบข้อมูลสมาคม" />;
  if (membersRes.error) return <ErrorBox message={membersRes.error.message} />;
  if (benRes.error) return <ErrorBox message={benRes.error.message} />;

  const assoc = assocRes.data;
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

  return (
    <main
      style={ctx.cssVars}
      className="min-h-screen bg-[var(--assoc-bg)] text-[var(--assoc-text,#FFFFFF)]"
    >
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
          theme={ctx.theme}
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