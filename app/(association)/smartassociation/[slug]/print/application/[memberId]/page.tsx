// app/(association)/smartassociation/[slug]/print/application/[memberId]/page.tsx
import { notFound } from 'next/navigation';
import {
  MemberApplicationA4,
  type BeneficiaryPrintData,
  type DigitMode,
  type MemberApplicationPrintData,
} from '@/components/association/MemberApplicationA4';
import { requireAssociationTenant } from '@/lib/association/tenant';

export const dynamic = 'force-dynamic';

const PDPA_FULL_ID_ROLES = new Set([
  'ADMIN',
  'PRESIDENT',
  'REGISTRAR',
  'TREASURER',
]);

const RELATIONSHIP_LABELS: Record<string, string> = {
  WIFE: 'ภรรยา',
  HUSBAND: 'สามี',
  CHILD: 'บุตร',
  FATHER: 'บิดา',
  MOTHER: 'มารดา',
  OLDER_SIBLING: 'พี่',
  YOUNGER_SIBLING: 'น้อง',
};

function pickStr(row: Record<string, unknown> | null, keys: string[]): string | null {
  if (!row) return null;
  for (const k of keys) {
    const val = row[k];
    if (typeof val === 'string' && val.trim().length > 0) return val.trim();
  }
  return null;
}

function pickNum(row: Record<string, unknown> | null, keys: string[]): number | null {
  if (!row) return null;
  for (const k of keys) {
    const val = row[k];
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    if (typeof val === 'string' && val.trim() !== '' && Number.isFinite(Number(val))) {
      return Number(val);
    }
  }
  return null;
}

function maskNationalId(raw: string | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  if (digits.length !== 13) return raw;
  return `${digits[0]}-XXXX-XXXXX-XX-${digits[12]}`;
}

function buildFallbackIdAddress(row: Record<string, unknown>): string | null {
  const direct = pickStr(row, ['id_address_text']);
  if (direct) return direct;

  const line = pickStr(row, ['address_line', 'address']);
  const sub = pickStr(row, ['subdistrict']);
  const dist = pickStr(row, ['district']);
  const prov = pickStr(row, ['province']);

  if (!line && !sub && !dist && !prov) {
    return pickStr(row, ['address_text']);
  }

  const isBkk = Boolean(prov && /กรุงเทพ|กทม/i.test(prov));
  return [
    line,
    sub ? `${isBkk ? 'แขวง' : 'ต.'}${sub}` : null,
    dist ? `${isBkk ? 'เขต' : 'อ.'}${dist}` : null,
    prov ? (isBkk ? prov : `จ.${prov}`) : null,
  ]
    .filter(Boolean)
    .join(' ');
}

export default async function MemberApplicationPrintPage({
  params,
}: {
  params: Promise<{ slug: string; memberId: string }>;
}) {
  const { slug, memberId } = await params;
  const ctx = await requireAssociationTenant(slug);
  const canViewFullId = PDPA_FULL_ID_ROLES.has(ctx.role);

  // ดึงสมาชิกโดยบังคับ association_id กันข้าม Tenant
  const { data: memberData, error: memberErr } = await ctx.db
    .from('members')
    .select('*')
    .eq('id', memberId)
    .eq('association_id', ctx.association.id)
    .maybeSingle();

  if (memberErr || !memberData) notFound();
  const mRow = memberData as unknown as Record<string, unknown>;

  const [assocRes, boardRes, benefRes, sensitiveRes] = await Promise.all([
    ctx.db
      .from('associations')
      .select('name_th, slug, logo_url, default_digit_mode, application_clause_5')
      .eq('id', ctx.association.id)
      .maybeSingle(),
    ctx.db
      .from('board_terms')
      .select('*')
      .eq('association_id', ctx.association.id)
      .eq('is_current', true)
      .maybeSingle(),
    ctx.db
      .from('member_beneficiaries')
      .select('*')
      .eq('association_id', ctx.association.id)
      .eq('member_id', memberId),
    canViewFullId
      ? ctx.db
          .from('member_sensitive_profiles')
          .select('*')
          .eq('association_id', ctx.association.id)
          .eq('member_id', memberId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  const assocRow = (assocRes.data ?? null) as unknown as Record<string, unknown> | null;
  const boardRow = (boardRes.data ?? null) as unknown as Record<string, unknown> | null;
  const sensitiveRow = (sensitiveRes.data ?? null) as unknown as Record<string, unknown> | null;

  const benefRows = ((benefRes.data ?? []) as unknown as Array<Record<string, unknown>>).sort(
    (a, b) => {
      const pa = pickNum(a, ['priority', 'beneficiary_order', 'order_no', 'slot_no', 'rank_order']) ?? 99;
      const pb = pickNum(b, ['priority', 'beneficiary_order', 'order_no', 'slot_no', 'rank_order']) ?? 99;
      return pa - pb;
    }
  );

  const benefSensitiveMap = new Map<string, string>();
  if (canViewFullId && benefRows.length > 0) {
    const benefIds = benefRows.map((b) => String(b.id)).filter(Boolean);
    const bsRes = await ctx.db
      .from('member_beneficiary_sensitive')
      .select('beneficiary_id, national_id')
      .eq('association_id', ctx.association.id)
      .in('beneficiary_id', benefIds);
    if (!bsRes.error && bsRes.data) {
      for (const row of bsRes.data as unknown as Array<{
        beneficiary_id: string;
        national_id: string | null;
      }>) {
        if (row.national_id) benefSensitiveMap.set(row.beneficiary_id, row.national_id);
      }
    }
  }

  function mapBeneficiary(row?: Record<string, unknown>): BeneficiaryPrintData | null {
    if (!row) return null;
    const id = String(row.id ?? '');
    const fullName =
      pickStr(row, ['full_name', 'beneficiary_name', 'name']) ??
      [pickStr(row, ['prefix', 'title']), pickStr(row, ['first_name']), pickStr(row, ['last_name'])]
        .filter(Boolean)
        .join(' ');
    const rawBenId =
      benefSensitiveMap.get(id) ?? pickStr(row, ['national_id_full', 'national_id', 'id_card_no']);

    const rawRel = pickStr(row, ['relationship', 'relation']);
    const relOther = pickStr(row, ['relationship_other']);
    const relation =
      rawRel?.toUpperCase() === 'OTHER'
        ? relOther ?? 'อื่นๆ'
        : rawRel
        ? RELATIONSHIP_LABELS[rawRel.toUpperCase()] ?? rawRel
        : null;

    return {
      fullName,
      nationalId: canViewFullId ? rawBenId : maskNationalId(rawBenId),
      address: pickStr(row, ['address_text', 'address']),
      relation,
      phone: pickStr(row, ['phone', 'tel', 'mobile']),
    };
  }

  const rankOrPrefix = [
    pickStr(mRow, ['rank_title', 'rank']),
    pickStr(mRow, ['prefix', 'title']),
  ]
    .filter((v, i, arr) => v && arr.indexOf(v) === i)
    .join(' ');
  const firstLast = [
    pickStr(mRow, ['first_name']),
    pickStr(mRow, ['last_name']),
  ]
    .filter(Boolean)
    .join(' ');
  const fullName =
    pickStr(mRow, ['full_name']) ??
    `${rankOrPrefix}${firstLast}`.trim();

  const rawFullId = pickStr(sensitiveRow, [
    'national_id_full',
    'national_id',
    'citizen_id',
    'id_card_no',
    'id_card',
  ]);
  const rawFallbackId = pickStr(mRow, [
    'national_id',
    'citizen_id',
    'national_id_masked',
    'id_card_masked',
  ]);
  const effectiveId = canViewFullId
    ? rawFullId ?? rawFallbackId
    : maskNationalId(rawFullId ?? rawFallbackId);
  const nationalIdMasked = Boolean(effectiveId) && (!canViewFullId || !rawFullId);

  const isSameAddr =
    typeof mRow.current_addr_same_as_id === 'boolean'
      ? mRow.current_addr_same_as_id
      : true;

  const memberPrint: MemberApplicationPrintData = {
    memberNo: pickStr(mRow, ['member_no', 'member_code', 'registration_no']),
    fullName,
    displayNameNoTitle: firstLast || fullName,
    positionBeforeRetire: pickStr(mRow, ['position_before_retire', 'former_position', 'position']),
    nationalId: effectiveId,
    nationalIdMasked,
    birthDateIso: pickStr(mRow, ['birth_date', 'dob', 'date_of_birth']),
    phone: pickStr(mRow, ['phone', 'mobile', 'tel']),
    email: pickStr(mRow, ['email']),
    idAddress: buildFallbackIdAddress(mRow),
    idPostalCode: pickStr(mRow, ['id_postal_code', 'postal_code', 'zip_code']),
    currentAddrSameAsId: isSameAddr,
    currentAddress: pickStr(mRow, ['current_address_text', 'current_address']),
    appliedDateIso: pickStr(mRow, ['applied_at', 'joined_date', 'join_date', 'created_at']),
    photoUrl: pickStr(mRow, ['photo_url', 'avatar_url']),
    spouseName: pickStr(mRow, ['spouse_name']),
    spouseAge: pickNum(mRow, ['spouse_age']),
    spousePhone: pickStr(mRow, ['spouse_phone']),
    spouseAddress: pickStr(mRow, ['spouse_address']),
    emergencyName: pickStr(mRow, ['emergency_contact_name', 'emergency_name']),
    emergencyPhone: pickStr(mRow, ['emergency_contact_phone', 'emergency_phone']),
    emergencyRelation: pickStr(mRow, ['emergency_contact_relation', 'emergency_relation']),
    emergencyAddress: pickStr(mRow, ['emergency_contact_address', 'emergency_address']),
    beneficiary1: mapBeneficiary(benefRows[0]),
    beneficiary2: mapBeneficiary(benefRows[1]),
    successorName: pickStr(mRow, ['successor_name']),
    successorRelation: pickStr(mRow, ['successor_relation']),
    successorPhone: pickStr(mRow, ['successor_phone']),
    successorAddress: pickStr(mRow, ['successor_address']),
    witness1Name: pickStr(mRow, ['witness_1_name']),
    witness2Name: pickStr(mRow, ['witness_2_name']),
    approvedDateIso: pickStr(mRow, ['approved_at']),
  };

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
      member={memberPrint}
      board={{
        presidentName: pickStr(boardRow, ['president_name']),
        presidentSigUrl: pickStr(boardRow, ['president_sig_url']),
        registrarName: pickStr(boardRow, ['registrar_name']),
        registrarSigUrl: pickStr(boardRow, ['registrar_sig_url']),
      }}
      backHref={`/smartassociation/${encodeURIComponent(ctx.association.slug)}/members`}
      defaultDigitMode={defaultDigitMode}
      printedDateIso={new Date().toISOString()}
    />
  );
}