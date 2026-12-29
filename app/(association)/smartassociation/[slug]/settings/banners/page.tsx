// app/(association)/smartassociation/[slug]/settings/banners/page.tsx
import {
  BannerStudioManager,
  type BannerRow,
  type EventOption,
} from '@/components/association/BannerStudioManager';
import { requireAssociationTenant } from '@/lib/association/tenant';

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

export default async function AssociationBannersPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const ctx = await requireAssociationTenant(slug);
  const { db, role } = ctx;
  const assocId = ctx.association.id;

  const [bannersRes, eventsRes] = await Promise.all([
    db
      .from('association_banners')
      .select(BANNER_COLS)
      .eq('association_id', assocId)
      .order('priority', { ascending: true })
      .order('created_at', { ascending: false }),
    db
      .from('association_events')
      .select('id, title, event_type, start_date, end_date, location, status')
      .eq('association_id', assocId)
      .order('start_date', { ascending: false })
      .limit(20),
  ]);

  if (bannersRes.error) return <BannersErrorState message={bannersRes.error.message} />;
  if (eventsRes.error) return <BannersErrorState message={eventsRes.error.message} />;

  return (
    <main
      style={ctx.cssVars}
      className="min-h-screen bg-[var(--assoc-bg)] text-[var(--assoc-text,#FFFFFF)]"
    >
      <div className="mx-auto max-w-5xl px-4 py-6">
        <BannerStudioManager
          association={{
            id: ctx.association.id,
            slug: ctx.association.slug,
            name_th: ctx.association.name_th,
            logo_url: ctx.association.logo_url,
            logo_bg_mode: ctx.association.logo_bg_mode,
          }}
          theme={ctx.theme}
          banners={(bannersRes.data ?? []) as unknown as BannerRow[]}
          events={(eventsRes.data ?? []) as EventOption[]}
          role={role}
          serverNowISO={new Date().toISOString()}
        />
      </div>
    </main>
  );
}