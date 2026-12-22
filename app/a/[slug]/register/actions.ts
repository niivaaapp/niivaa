// app/a/[slug]/register/actions.ts
'use server';

import { z } from 'zod';
import { createClient } from '@/utils/supabase/server';

const relationshipEnum = z.enum([
  'WIFE',
  'HUSBAND',
  'CHILD',
  'FATHER',
  'MOTHER',
  'OLDER_SIBLING',
  'YOUNGER_SIBLING',
  'OTHER',
]);

const genderEnum = z.enum(['MALE', 'FEMALE', 'OTHER']).optional().or(z.literal(''));

function isValidThaiNationalId(id: string): boolean {
  if (!/^\d{13}$/.test(id)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    sum += Number(id[i]) * (13 - i);
  }
  const check = (11 - (sum % 11)) % 10;
  return check === Number(id[12]);
}

const beneficiary1Schema = z
  .object({
    fullName: z.string().trim().min(2, 'กรุณากรอกชื่อ-สกุลผู้รับประโยชน์รายที่ 1'),
    gender: genderEnum,
    relationship: relationshipEnum,
    relationshipOther: z.string().trim().max(80).optional().or(z.literal('')),
    phone: z.string().trim().max(30).optional().or(z.literal('')),
    address: z.string().trim().max(400).optional().or(z.literal('')),
  })
  .refine(
    (b) => b.relationship !== 'OTHER' || (b.relationshipOther ?? '').trim().length >= 1,
    { message: 'กรุณาระบุความเกี่ยวข้องของผู้รับประโยชน์รายที่ 1' }
  );

const beneficiary2Schema = z
  .object({
    fullName: z.string().trim().max(160).optional().or(z.literal('')),
    gender: genderEnum,
    relationship: relationshipEnum.optional().or(z.literal('')),
    relationshipOther: z.string().trim().max(80).optional().or(z.literal('')),
    phone: z.string().trim().max(30).optional().or(z.literal('')),
    address: z.string().trim().max(400).optional().or(z.literal('')),
  })
  .refine(
    (b) => !b.fullName || Boolean(b.relationship),
    { message: 'กรุณาเลือกความเกี่ยวข้องของผู้รับประโยชน์รายที่ 2' }
  )
  .refine(
    (b) =>
      !b.fullName ||
      b.relationship !== 'OTHER' ||
      (b.relationshipOther ?? '').trim().length >= 1,
    { message: 'กรุณาระบุความเกี่ยวข้องของผู้รับประโยชน์รายที่ 2' }
  );

const publicRegisterSchema = z.object({
  slug: z.string().trim().min(3).max(60),
  prefix: z.string().trim().min(1, 'กรุณาระบุคำนำหน้าชื่อ / ยศ').max(60),
  firstName: z.string().trim().min(1, 'กรุณากรอกชื่อ').max(100),
  lastName: z.string().trim().min(1, 'กรุณากรอกนามสกุล').max(100),
  birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'กรุณาเลือกวันเกิด'),
  nationalId: z
    .string()
    .transform((v) => v.replace(/\D/g, ''))
    .refine(isValidThaiNationalId, 'เลขประจำตัวประชาชน 13 หลักไม่ถูกต้องตามหลักตรวจสอบ'),
  addressLine: z.string().trim().min(2, 'กรุณากรอกบ้านเลขที่/หมู่/ถนน').max(250),
  subdistrict: z.string().trim().min(1, 'กรุณากรอกตำบล/แขวง').max(100),
  district: z.string().trim().min(1, 'กรุณากรอกอำเภอ/เขต').max(100),
  province: z.string().trim().min(1, 'กรุณากรอกจังหวัด').max(100),
  postalCode: z.string().trim().regex(/^\d{5}$/, 'รหัสไปรษณีย์ต้องเป็นตัวเลข 5 หลัก'),
  phone: z.string().trim().min(8, 'กรุณากรอกหมายเลขโทรศัพท์ที่ติดต่อได้').max(30),
  email: z.string().trim().email('รูปแบบอีเมลไม่ถูกต้อง').optional().or(z.literal('')),
  joinedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'รูปแบบวันที่สมัครไม่ถูกต้อง'),
  note: z.string().trim().max(500).optional().or(z.literal('')),
  beneficiary1: beneficiary1Schema,
  beneficiary2: beneficiary2Schema,
  pdpaConsent: z.literal(true, {
    message: 'กรุณาติ๊กยินยอมให้เก็บรวบรวมข้อมูลส่วนบุคคล (PDPA)',
  }),
});

export type PublicRegisterInput = z.input<typeof publicRegisterSchema>;

interface RpcResult {
  ok?: boolean;
  applicationId?: string;
  referenceCode?: string;
}

export async function submitPublicMemberAction(raw: PublicRegisterInput) {
  const parsed = publicRegisterSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? 'กรุณาตรวจสอบข้อมูลที่กรอกให้ครบถ้วน',
    };
  }

  const { slug, ...payload } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema('assoc')
    .rpc('submit_public_member_application', {
      p_slug: slug,
      p_payload: payload,
    });

  const rpcRes = data as RpcResult | null;
  if (error || !rpcRes?.ok || !rpcRes.referenceCode) {
    return {
      ok: false as const,
      error: error?.message ?? 'ส่งใบสมัครไม่สำเร็จ กรุณาลองใหม่อีกครั้ง',
    };
  }

  return {
    ok: true as const,
    referenceCode: rpcRes.referenceCode,
  };
}