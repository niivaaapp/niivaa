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

function buildIdAddressText(parts: {
  addressLine: string;
  subdistrict: string;
  district: string;
  province: string;
}): string {
  const isBkk = /กรุงเทพ|กทม/i.test(parts.province);
  const subLabel = isBkk ? 'แขวง' : 'ต.';
  const distLabel = isBkk ? 'เขต' : 'อ.';
  return [
    parts.addressLine.trim(),
    parts.subdistrict.trim() ? `${subLabel}${parts.subdistrict.trim()}` : '',
    parts.district.trim() ? `${distLabel}${parts.district.trim()}` : '',
    parts.province.trim() ? (isBkk ? parts.province.trim() : `จ.${parts.province.trim()}`) : '',
  ]
    .filter(Boolean)
    .join(' ');
}

const optionalThaiNationalIdSchema = z
  .string()
  .transform((v) => v.replace(/\D/g, ''))
  .refine(
    (v) => v === '' || isValidThaiNationalId(v),
    'เลขประจำตัวประชาชนผู้รับประโยชน์ไม่ถูกต้องตามหลักตรวจสอบ (หรือเว้นว่างไว้)'
  );

const beneficiary1Schema = z
  .object({
    fullName: z.string().trim().min(2, 'กรุณากรอกชื่อ-สกุลผู้รับประโยชน์รายที่ 1').max(160),
    gender: genderEnum,
    nationalId: optionalThaiNationalIdSchema,
    relationship: relationshipEnum,
    relationshipOther: z.string().trim().max(80),
    phone: z.string().trim().max(30),
    address: z.string().trim().max(400),
  })
  .refine(
    (b) => b.relationship !== 'OTHER' || b.relationshipOther.trim().length >= 1,
    { message: 'กรุณาระบุความเกี่ยวข้องของผู้รับประโยชน์รายที่ 1' }
  );

const beneficiary2Schema = z
  .object({
    fullName: z.string().trim().max(160),
    gender: genderEnum,
    nationalId: optionalThaiNationalIdSchema,
    relationship: relationshipEnum.optional().or(z.literal('')),
    relationshipOther: z.string().trim().max(80),
    phone: z.string().trim().max(30),
    address: z.string().trim().max(400),
  })
  .refine(
    (b) => !b.fullName || Boolean(b.relationship),
    { message: 'กรุณาเลือกความเกี่ยวข้องของผู้รับประโยชน์รายที่ 2' }
  )
  .refine(
    (b) =>
      !b.fullName ||
      b.relationship !== 'OTHER' ||
      b.relationshipOther.trim().length >= 1,
    { message: 'กรุณาระบุความเกี่ยวข้องของผู้รับประโยชน์รายที่ 2' }
  );

const publicRegisterSchema = z
  .object({
    slug: z.string().trim().min(3).max(60),
    prefix: z.string().trim().min(1, 'กรุณาระบุคำนำหน้าชื่อ / ยศ').max(60),
    firstName: z.string().trim().min(1, 'กรุณากรอกชื่อ').max(100),
    lastName: z.string().trim().min(1, 'กรุณากรอกนามสกุล').max(100),
    positionBeforeRetire: z.string().trim().max(200),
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
    currentAddrSameAsId: z.boolean(),
    currentAddressText: z.string().trim().max(400),
    phone: z.string().trim().min(8, 'กรุณากรอกหมายเลขโทรศัพท์ที่ติดต่อได้').max(30),
    email: z.string().trim().email('รูปแบบอีเมลไม่ถูกต้อง').or(z.literal('')),
    joinedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'รูปแบบวันที่สมัครไม่ถูกต้อง'),
    note: z.string().trim().max(500),
    spouseName: z.string().trim().max(160),
    spouseAge: z
      .string()
      .trim()
      .refine(
        (v) => v === '' || (/^\d{1,3}$/.test(v) && Number(v) >= 1 && Number(v) <= 130),
        'อายุคู่สมรสต้องเป็นตัวเลขระหว่าง 1–130 ปี'
      ),
    spousePhone: z.string().trim().max(30),
    spouseAddress: z.string().trim().max(400),
    emergencyContactName: z.string().trim().max(160),
    emergencyContactRelation: z.string().trim().max(80),
    emergencyContactPhone: z.string().trim().max(30),
    emergencyContactAddress: z.string().trim().max(400),
    beneficiary1: beneficiary1Schema,
    beneficiary2: beneficiary2Schema,
    successorName: z.string().trim().max(160),
    successorRelation: z.string().trim().max(80),
    successorPhone: z.string().trim().max(30),
    successorAddress: z.string().trim().max(400),
    witness1Name: z.string().trim().max(160),
    witness2Name: z.string().trim().max(160),
    rulesAccepted: z.literal(true, {
      message: 'กรุณายืนยันว่าได้อ่านและเข้าใจข้อบังคับของสมาคม/ชมรม',
    }),
    pdpaConsent: z.literal(true, {
      message: 'กรุณาติ๊กยินยอมให้เก็บรวบรวมข้อมูลส่วนบุคคล (PDPA)',
    }),
  })
  .superRefine((data, ctx) => {
    if (!data.currentAddrSameAsId && data.currentAddressText.trim().length < 5) {
      ctx.addIssue({
        code: 'custom',
        path: ['currentAddressText'],
        message: 'กรุณาระบุที่อยู่ปัจจุบัน หรือเลือกใช้ที่อยู่ตามบัตรประจำตัวประชาชน',
      });
    }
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

  const { slug, spouseAge, ...rest } = parsed.data;
  const idAddressText = buildIdAddressText({
    addressLine: rest.addressLine,
    subdistrict: rest.subdistrict,
    district: rest.district,
    province: rest.province,
  });

  const payload = {
    ...rest,
    idAddressText,
    idPostalCode: rest.postalCode,
    currentAddressText: rest.currentAddrSameAsId ? '' : rest.currentAddressText,
    spouseAge: spouseAge === '' ? null : Number(spouseAge),
  };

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