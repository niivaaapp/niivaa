// app/(association)/smartassociation/[slug]/settings/profile/page.tsx
import { AssociationSettingsTabs } from '@/components/association/AssociationSettingsTabs';
import { requireAssociationTenant } from '@/lib/association/tenant';

export const dynamic = 'force-dynamic';

function ErrorBox({ message }: { message: string }) {
  return (
    <main className="min-h-screen bg-[#0a1128] px-4 py-12 text-white">
      <div className="mx-auto max-w-lg rounded-2xl border border-amber-400/60 bg-[#002B49] p-6">
        <h1 className="text-lg font-bold text-amber-200">
          ไม่สามารถโหลดหน้าตั้งค่าสมาคมได้
        </h1>
        <p className="mt-2 text-sm text-slate-200">{message}</p>
      </div>
    </main>
  );
}

export default async function AssociationSettingsProfilePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const ctx = await requireAssociationTenant(slug);
  const { db, role } = ctx;
  const assocId = ctx.association.id;

  const [assocRes, themeRes, boardTermRes] = await Promise.all([
    db.from('associations').select('*').eq('id', assocId).maybeSingle(),
    db
      .from('association_themes')
      .select('*')
      .eq('association_id', assocId)
      .maybeSingle(),
    db
      .from('board_terms')
      .select('*')
      .eq('association_id', assocId)
      .eq('is_current', true)
      .maybeSingle(),
  ]);

  if (assocRes.error) return <ErrorBox message={assocRes.error.message} />;
  if (!assocRes.data) return <ErrorBox message="ไม่พบข้อมูลสมาคม" />;
  if (themeRes.error) return <ErrorBox message={themeRes.error.message} />;
  if (boardTermRes.error) return <ErrorBox message={boardTermRes.error.message} />;

  return (
    <main
      style={ctx.cssVars}
      className="min-h-screen bg-[var(--assoc-bg)] text-[var(--assoc-text,#FFFFFF)]"
    >
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-6">
        <AssociationSettingsTabs
          association={assocRes.data}
          theme={themeRes.data}
          currentBoard={boardTermRes.data}
          role={role}
        />
      </div>
    </main>
  );
}