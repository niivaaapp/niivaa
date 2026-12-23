// app/(association)/smartassociation/[slug]/print/application/page.tsx
import {
  MemberApplicationA4,
  type DigitMode,
} from '@/components/association/MemberApplicationA4';
import { requireAssociationTenant } from '@/lib/association/tenant';

export const dynamic = 'force-dynamic';

export default async function BlankApplicationPrintPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const ctx = await requireAssociationTenant(slug);

  const [assocRes, boardRes] = await Promise.all([
    ctx.db
      .from('associations')
      .select('name_th, slug, logo_url, default_digit_mode, application_clause_5')
      .eq('id', ctx.association.id)
      .maybeSingle(),
    ctx.db
      .from('board_terms')
      .select('president_name, president_sig_url, secretary_name, secretary_sig_url, registrar_name, registrar_sig_url')
      .eq('association_id', ctx.association.id)
      .eq('is_current', true)
      .maybeSingle(),
  ]);

  // Fallback กรณีที่ยังไม่ได้รัน SQL เพิ่มคอลัมน์ application_clause_5 หรือ registrar_name
  const assocRow = (assocRes.data ?? null) as Record<string, unknown> | null;
  const boardRow = (boardRes.data ?? null) as Record<string, unknown> | null;

  const isSisaketClub = ctx.association.slug === 'sisaket-retired-police';
  const defaultClause5 = isSisaketClub
    ? 'ข้าพเจ้าขอสมัครเป็นสมาชิกชมรมตำรวจบำนาญและสมาชิกสหกรณ์ออมทรัพย์ตำรวจศรีสะเกษจำกัดหน่วยบำนาญ'
    : `ข้าพเจ้าขอสมัครเป็นสมาชิก${ctx.association.name_th}`;

  const rawDigitMode = String(assocRow?.default_digit_mode ?? 'arabic').toLowerCase();
  const defaultDigitMode: DigitMode = rawDigitMode === 'thai' ? 'thai' : 'arabic';

  return (
    <MemberApplicationA4
      association={{
        nameTh: String(assocRow?.name_th ?? ctx.association.name_th),
        slug: ctx.association.slug,
        logoUrl: (assocRow?.logo_url as string | null) ?? ctx.association.logo_url,
        clause5Text:
          (assocRow?.application_clause_5 as string | null) ?? defaultClause5,
      }}
      member={null}
      board={{
        presidentName: (boardRow?.president_name as string | null) ?? null,
        presidentSigUrl: (boardRow?.president_sig_url as string | null) ?? null,
        registrarName: (boardRow?.registrar_name as string | null) ?? null,
        registrarSigUrl: (boardRow?.registrar_sig_url as string | null) ?? null,
      }}
      backHref={`/smartassociation/${encodeURIComponent(ctx.association.slug)}/members`}
      defaultDigitMode={defaultDigitMode}
      printedDateIso={new Date().toISOString()}
    />
  );
}