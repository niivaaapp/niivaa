// app/(association)/smartassociation/[slug]/members/actions.ts
'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/utils/supabase/server';
import { getRelationshipLabel } from '@/lib/association/member-welfare-utils';

const relEnum = z.enum([
  'WIFE',
  'HUSBAND',
  'CHILD',
  'FATHER',
  'MOTHER',
  'OLDER_SIBLING',
  'YOUNGER_SIBLING',
  'OTHER',
]);

const genderEnum = z
  .enum(['MALE', 'FEMALE', 'OTHER'])
  .optional()
  .or(z.literal(''));

const statusEnum = z.enum([
  'PENDING',
  'ACTIVE',
  'INACTIVE',
  'RESIGNED',
  'DECEASED',
  'REJECTED',
]);

const approveSchema = z.object({
  associationId: z.string().uuid(),
  memberId: z.string().uuid(),
  memberNo: z.string().trim().min(1, 'กรุณาระบุเลขที่สมาชิก').max(40),
  joinedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal('')),
});

const statusSchema = z.object({
  associationId: z.string().uuid(),
  memberId: z.string().uuid(),
  status: statusEnum,
});

const updateMemberSchema = z.object({
  associationId: z.string().uuid(),
  memberId: z.string().uuid(),
  memberNo: z.string().trim().max(40).optional().or(z.literal('')),
  prefix: z.string().trim().max(60).optional().or(z.literal('')),
  firstName: z.string().trim().min(1, 'กรุณากรอกชื่อ').max(100),
  lastName: z.string().trim().min(1, 'กรุณากรอกนามสกุล').max(100),
  birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal('')),
  joinedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal('')),
  phone: z.string().trim().max(30).optional().or(z.literal('')),
  email: z.string().trim().email('รูปแบบอีเมลไม่ถูกต้อง').optional().or(z.literal('')),
  addressLine: z.string().trim().max(250).optional().or(z.literal('')),
  subdistrict: z.string().trim().max(100).optional().or(z.literal('')),
  district: z.string().trim().max(100).optional().or(z.literal('')),
  province: z.string().trim().max(100).optional().or(z.literal('')),
  postalCode: z
    .string()
    .trim()
    .refine((v) => !v || /^\d{5}$/.test(v), 'รหัสไปรษณีย์ต้องเป็นตัวเลข 5 หลัก')
    .optional()
    .or(z.literal('')),
  note: z.string().trim().max(500).optional().or(z.literal('')),
  status: statusEnum,
});

const beneficiaryEntrySchema = z.object({
  fullName: z.string().trim().max(160).optional().or(z.literal('')),
  gender: genderEnum,
  relationship: relEnum.optional().or(z.literal('')),
  relationshipOther: z.string().trim().max(80).optional().or(z.literal('')),
  phone: z.string().trim().max(30).optional().or(z.literal('')),
  addressText: z.string().trim().max(400).optional().or(z.literal('')),
  isDeceased: z.boolean().default(false),
  deceasedDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal('')),
});

const saveBeneficiariesSchema = z.object({
  associationId: z.string().uuid(),
  memberId: z.string().uuid(),
  beneficiary1: beneficiaryEntrySchema,
  beneficiary2: beneficiaryEntrySchema,
});

async function assertCanManageMembers(
  associationId: string,
  allowedRoles: string[]
) {
  const supabase = await createClient();
  const { data: authData, error: authErr } = await supabase.auth.getUser();
  if (authErr || !authData.user) {
    return { ok: false as const, error: 'กรุณาเข้าสู่ระบบก่อนดำเนินการ' };
  }

  const db = supabase.schema('assoc');
  const { data: member, error: memberErr } = await db
    .from('association_memberships')
    .select('role, is_active')
    .eq('association_id', associationId)
    .eq('user_id', authData.user.id)
    .maybeSingle();

  if (memberErr) {
    return { ok: false as const, error: memberErr.message };
  }
  if (!member?.is_active || !allowedRoles.includes(member.role)) {
    return { ok: false as const, error: 'คุณไม่มีสิทธิ์จัดการทะเบียนสมาชิก' };
  }

  const { data: assoc, error: assocErr } = await db
    .from('associations')
    .select('slug')
    .eq('id', associationId)
    .maybeSingle();

  if (assocErr) {
    return { ok: false as const, error: assocErr.message };
  }
  if (!assoc?.slug) {
    return { ok: false as const, error: 'ไม่พบข้อมูลสมาคม' };
  }

  return { ok: true as const, db, slug: assoc.slug as string };
}

function revalidateMemberPaths(slug: string, memberId?: string) {
  revalidatePath(`/smartassociation/${slug}/members`);
  revalidatePath(`/smartassociation/${slug}/dashboard`);
  revalidatePath(`/smartassociation/${slug}/print/dues-register`);
  if (memberId) {
    revalidatePath(`/smartassociation/${slug}/print/member-welfare/${memberId}`);
    revalidatePath(`/smartassociation/${slug}/print/application/${memberId}`);
  }
}

function buildAddressText(parts: {
  addressLine?: string;
  subdistrict?: string;
  district?: string;
  province?: string;
  postalCode?: string;
}): string | null {
  const items = [
    parts.addressLine?.trim() || '',
    parts.subdistrict?.trim() ? `ต.${parts.subdistrict.trim()}` : '',
    parts.district?.trim() ? `อ.${parts.district.trim()}` : '',
    parts.province?.trim() ? `จ.${parts.province.trim()}` : '',
    parts.postalCode?.trim() || '',
  ].filter(Boolean);
  return items.length > 0 ? items.join(' ') : null;
}

export async function approveMemberAction(raw: z.infer<typeof approveSchema>) {
  const parsed = approveSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? 'ข้อมูลอนุมัติไม่ถูกต้อง',
    };
  }
  const d = parsed.data;
  const guard = await assertCanManageMembers(d.associationId, [
    'ADMIN',
    'PRESIDENT',
    'REGISTRAR',
  ]);
  if (!guard.ok) return guard;

  const updatePayload: Record<string, string> = {
    member_no: d.memberNo,
    status: 'ACTIVE',
    updated_at: new Date().toISOString(),
  };
  if (d.joinedDate) updatePayload.joined_date = d.joinedDate;

  const { data: updated, error } = await guard.db
    .from('members')
    .update(updatePayload)
    .eq('id', d.memberId)
    .eq('association_id', d.associationId)
    .select('id')
    .maybeSingle();

  if (error) {
    if (error.code === '23505') {
      return {
        ok: false as const,
        error: `เลขที่สมาชิก "${d.memberNo}" มีอยู่แล้ว กรุณาใช้เลขอื่น`,
      };
    }
    return { ok: false as const, error: error.message };
  }
  if (!updated) {
    return { ok: false as const, error: 'ไม่พบข้อมูลสมาชิกในสมาคมนี้' };
  }

  revalidateMemberPaths(guard.slug, d.memberId);
  return { ok: true as const };
}

export async function updateMemberStatusAction(
  raw: z.infer<typeof statusSchema>
) {
  const parsed = statusSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false as const, error: 'พารามิเตอร์ไม่ถูกต้อง' };
  }
  const d = parsed.data;
  const guard = await assertCanManageMembers(d.associationId, [
    'ADMIN',
    'PRESIDENT',
    'REGISTRAR',
  ]);
  if (!guard.ok) return guard;

  const { data: updated, error } = await guard.db
    .from('members')
    .update({ status: d.status, updated_at: new Date().toISOString() })
    .eq('id', d.memberId)
    .eq('association_id', d.associationId)
    .select('id')
    .maybeSingle();

  if (error) return { ok: false as const, error: error.message };
  if (!updated) {
    return { ok: false as const, error: 'ไม่พบข้อมูลสมาชิกในสมาคมนี้' };
  }

  revalidateMemberPaths(guard.slug, d.memberId);
  return { ok: true as const };
}

export async function updateMemberProfileAction(
  raw: z.infer<typeof updateMemberSchema>
) {
  const parsed = updateMemberSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? 'ข้อมูลสมาชิกไม่ถูกต้อง',
    };
  }
  const d = parsed.data;
  const guard = await assertCanManageMembers(d.associationId, [
    'ADMIN',
    'REGISTRAR',
  ]);
  if (!guard.ok) return guard;

  const { data: updated, error } = await guard.db
    .from('members')
    .update({
      member_no: d.memberNo || null,
      prefix: d.prefix || null,
      first_name: d.firstName,
      last_name: d.lastName,
      birth_date: d.birthDate || null,
      joined_date: d.joinedDate || null,
      phone: d.phone || null,
      email: d.email || null,
      address_line: d.addressLine || null,
      subdistrict: d.subdistrict || null,
      district: d.district || null,
      province: d.province || null,
      postal_code: d.postalCode || null,
      address_text: buildAddressText(d),
      note: d.note || null,
      status: d.status,
      updated_at: new Date().toISOString(),
    })
    .eq('id', d.memberId)
    .eq('association_id', d.associationId)
    .select('id')
    .maybeSingle();

  if (error) {
    if (error.code === '23505') {
      return {
        ok: false as const,
        error: `เลขที่สมาชิก "${d.memberNo}" ซ้ำกับสมาชิกท่านอื่น`,
      };
    }
    return { ok: false as const, error: error.message };
  }
  if (!updated) {
    return { ok: false as const, error: 'ไม่พบข้อมูลสมาชิกในสมาคมนี้' };
  }

  revalidateMemberPaths(guard.slug, d.memberId);
  return { ok: true as const };
}

export async function saveBeneficiariesAction(
  raw: z.infer<typeof saveBeneficiariesSchema>
) {
  const parsed = saveBeneficiariesSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? 'ข้อมูลผู้รับประโยชน์ไม่ถูกต้อง',
    };
  }
  const d = parsed.data;

  // ตรวจสอบความครบถ้วนของรายที่ 1 และ 2
  const entries = [
    { priority: 1 as const, data: d.beneficiary1 },
    { priority: 2 as const, data: d.beneficiary2 },
  ];

  for (const item of entries) {
    const name = item.data.fullName?.trim() ?? '';
    if (!name) continue;
    if (name.length < 2) {
      return {
        ok: false as const,
        error: `ชื่อผู้รับประโยชน์รายที่ ${item.priority} ต้องมีอย่างน้อย 2 ตัวอักษร`,
      };
    }
    if (!item.data.relationship) {
      return {
        ok: false as const,
        error: `กรุณาเลือกความเกี่ยวข้องของผู้รับประโยชน์รายที่ ${item.priority}`,
      };
    }
    if (
      item.data.relationship === 'OTHER' &&
      !(item.data.relationshipOther ?? '').trim()
    ) {
      return {
        ok: false as const,
        error: `กรุณาระบุความเกี่ยวข้องของผู้รับประโยชน์รายที่ ${item.priority}`,
      };
    }
  }

  const guard = await assertCanManageMembers(d.associationId, [
    'ADMIN',
    'REGISTRAR',
  ]);
  if (!guard.ok) return guard;

  // ตรวจยืนยันว่า memberId เป็นสมาชิกของสมาคมนี้จริงก่อนบันทึกผู้รับประโยชน์
  const { data: targetMember, error: targetErr } = await guard.db
    .from('members')
    .select('id')
    .eq('id', d.memberId)
    .eq('association_id', d.associationId)
    .maybeSingle();

  if (targetErr) return { ok: false as const, error: targetErr.message };
  if (!targetMember) {
    return { ok: false as const, error: 'ไม่พบข้อมูลสมาชิกในสมาคมนี้' };
  }

  for (const item of entries) {
    const name = item.data.fullName?.trim() ?? '';
    if (!name) {
      // ถ้าล้างชื่อรายที่ 2 ออก ให้ลบเรคคอร์ดสำรองสิทธิ์ออก
      const { error: delErr } = await guard.db
        .from('member_beneficiaries')
        .delete()
        .eq('association_id', d.associationId)
        .eq('member_id', d.memberId)
        .eq('priority', item.priority);
      if (delErr) return { ok: false as const, error: delErr.message };
      continue;
    }

    const payload = {
      association_id: d.associationId,
      member_id: d.memberId,
      priority: item.priority,
      full_name: name,
      gender: item.data.gender || null,
      relationship: item.data.relationship,
      relationship_other:
        item.data.relationship === 'OTHER'
          ? item.data.relationshipOther?.trim() || null
          : null,
      phone: item.data.phone?.trim() || null,
      address_text: item.data.addressText?.trim() || null,
      is_deceased: item.data.isDeceased,
      // ตรงกับ CHECK (is_deceased = TRUE OR deceased_date IS NULL)
      deceased_date: item.data.isDeceased
        ? item.data.deceasedDate || null
        : null,
      updated_at: new Date().toISOString(),
    };

    const { error: upsertErr } = await guard.db
      .from('member_beneficiaries')
      .upsert(payload, { onConflict: 'association_id,member_id,priority' });
    if (upsertErr) return { ok: false as const, error: upsertErr.message };
  }

  // ซิงก์คอลัมน์สำรอง beneficiary_name / beneficiary_relation บน assoc.members
  // ให้สะท้อนผู้รับสิทธิ์ที่มีผลจริง (รายที่ 2 ขึ้นแทนเฉพาะเมื่อรายที่ 1 เสียชีวิต)
  const b1Name = d.beneficiary1.fullName?.trim() ?? '';
  const b2Name = d.beneficiary2.fullName?.trim() ?? '';
  const entitled =
    b1Name && !d.beneficiary1.isDeceased
      ? d.beneficiary1
      : b1Name && d.beneficiary1.isDeceased && b2Name && !d.beneficiary2.isDeceased
      ? d.beneficiary2
      : !b1Name && b2Name
      ? d.beneficiary2
      : null;

  const { error: syncErr } = await guard.db
    .from('members')
    .update({
      beneficiary_name: entitled?.fullName?.trim() || null,
      beneficiary_relation: entitled
        ? getRelationshipLabel(entitled.relationship, entitled.relationshipOther)
        : null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', d.memberId)
    .eq('association_id', d.associationId);

  if (syncErr) return { ok: false as const, error: syncErr.message };

  revalidateMemberPaths(guard.slug, d.memberId);
  return { ok: true as const };
}