// app/(association)/smartassociation/onboarding/actions.ts
'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/utils/supabase/server';

const hexSchema = z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'รหัสสีต้องอยู่ในรูปแบบ #RRGGBB');
const optUrl = z
  .string()
  .trim()
  .refine(
    (v) => !v || /^https?:\/\//i.test(v) || v.startsWith('/'),
    'ลิงก์ต้องขึ้นต้นด้วย http:// หรือ https://'
  )
  .optional()
  .or(z.literal(''));

const RESERVED_SLUGS = new Set([
  'admin',
  'api',
  'login',
  'signup',
  'settings',
  'onboarding',
  'smartassociation',
]);

const onboardingSchema = z.object({
  associationId: z.string().uuid().optional().or(z.literal('')),
  // Step 1
  assocType: z.enum(['RETIRED', 'EXECUTIVE', 'ALUMNI', 'CLUB', 'GENERAL']),
  isRegisteredJuristic: z.boolean(),
  nameTh: z.string().trim().min(3, 'กรุณากรอกชื่อสมาคมอย่างน้อย 3 ตัวอักษร'),
  nameEn: z.string().trim().optional().or(z.literal('')),
  shortNameTh: z.string().trim().max(20).optional().or(z.literal('')),
  slug: z
    .string()
    .trim()
    .min(3, 'URL Slug ต้องมีอย่างน้อย 3 ตัวอักษร')
    .max(60)
    .regex(/^[a-z0-9-]+$/, 'ใช้ได้เฉพาะตัวอักษรภาษาอังกฤษตัวเล็ก ตัวเลข และขีดกลาง (-)')
    .refine((v) => !RESERVED_SLUGS.has(v), 'ไม่สามารถใช้ชื่อ Slug สงวนนี้ได้'),
  registrationNo: z.string().trim().optional().or(z.literal('')),
  taxId: z
    .string()
    .trim()
    .refine((v) => !v || /^\d{13}$/.test(v), 'เลขประจำตัวผู้เสียภาษีต้องเป็นตัวเลข 13 หลัก')
    .optional()
    .or(z.literal('')),
  // Step 2
  termLabel: z.string().trim().min(2, 'กรุณาระบุชื่อวาระคณะกรรมการ'),
  presidentName: z.string().trim().min(2, 'กรุณาระบุชื่อนายกสมาคม/ประธานชมรม'),
  presidentPhone: z.string().trim().optional().or(z.literal('')),
  presidentEmail: z.string().trim().email('รูปแบบอีเมลไม่ถูกต้อง').optional().or(z.literal('')),
  treasurerName: z.string().trim().optional().or(z.literal('')),
  secretaryName: z.string().trim().optional().or(z.literal('')),
  phone: z.string().trim().optional().or(z.literal('')),
  email: z.string().trim().email('รูปแบบอีเมลสมาคมไม่ถูกต้อง').optional().or(z.literal('')),
  addressLine: z.string().trim().optional().or(z.literal('')),
  subdistrict: z.string().trim().optional().or(z.literal('')),
  district: z.string().trim().optional().or(z.literal('')),
  province: z.string().trim().optional().or(z.literal('')),
  postalCode: z.string().trim().max(5).optional().or(z.literal('')),
  lineOaId: z.string().trim().optional().or(z.literal('')),
  // Step 3
  logoUrl: optUrl,
  logoBgMode: z.enum(['TRANSPARENT', 'WHITE_CIRCLE', 'WHITE_ROUNDED']),
  presetKey: z.string().trim().default('niivaa-midnight'),
  bgPrimary: hexSchema,
  bgModal: hexSchema,
  borderAccent: hexSchema,
  btnPrimary: hexSchema,
  textPrimary: hexSchema.default('#FFFFFF'),
  textModal: hexSchema.default('#FFFFFF'),
  // Step 4
  bannerMode: z.enum(['STUDIO_TEMPLATE', 'UPLOAD_IMAGE']),
  bannerTemplateKey: z.string().trim().default('welcome-default'),
  bannerTitle: z.string().trim().min(2, 'กรุณาระบุหัวข้อแบนเนอร์'),
  bannerSubtitle: z.string().trim().optional().or(z.literal('')),
  bannerBadge: z.string().trim().optional().or(z.literal('')),
  bannerCtaLabel: z.string().trim().optional().or(z.literal('')),
  bannerImageUrl: optUrl,
  bannerOverlayOpacity: z.number().min(0).max(0.9).default(0.45),
  // Step 5 (optional)
  skipFinanceSetup: z.boolean().default(false),
  fiscalYearStartMonth: z.union([z.literal(1), z.literal(10)]).default(1),
  defaultDigitMode: z.enum(['ARABIC', 'THAI']).default('ARABIC'),
  bankCode: z.string().trim().optional().or(z.literal('')),
  bankAccountName: z.string().trim().optional().or(z.literal('')),
  bankAccountNo: z.string().trim().optional().or(z.literal('')),
  bankBranchName: z.string().trim().optional().or(z.literal('')),
  promptpayId: z.string().trim().optional().or(z.literal('')),
  openingCashBalance: z.number().min(0).default(0),
  openingBankBalance: z.number().min(0).default(0),
});

export type OnboardingPayload = z.infer<typeof onboardingSchema>;

interface OnboardingRpcResult {
  ok?: boolean;
  associationId?: string;
  slug?: string;
}

export async function completeOnboardingAction(raw: OnboardingPayload) {
  const parsed = onboardingSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? 'ข้อมูลไม่ครบถ้วน',
    };
  }
  const data = parsed.data;

  const supabase = await createClient();
  const { data: userRes } = await supabase.auth.getUser();
  const user = userRes.user;
  if (!user) {
    return { ok: false as const, error: 'กรุณาเข้าสู่ระบบก่อนบันทึกข้อมูล' };
  }

  const { data: result, error } = await supabase
    .schema('assoc')
    .rpc('complete_association_onboarding', { p_payload: data });

  const rpcResult = result as OnboardingRpcResult | null;

  if (error || !rpcResult?.ok || !rpcResult.associationId || !rpcResult.slug) {
    return {
      ok: false as const,
      error: error?.message ?? 'บันทึกการตั้งค่าสมาคมไม่สำเร็จ',
    };
  }

  // บันทึกสีฟ้อนต์เพิ่มเติมโดยตรง เผื่อฟังก์ชัน RPC เดิมยังไม่ได้อัปเดตให้รองรับ 2 คอลัมน์ใหม่
  const { error: themeTextError } = await supabase
    .schema('assoc')
    .from('association_themes')
    .update({
      text_primary: data.textPrimary.toUpperCase(),
      text_modal: data.textModal.toUpperCase(),
    })
    .eq('association_id', rpcResult.associationId);

  if (themeTextError) {
    console.error('completeOnboardingAction theme text update error:', themeTextError);
    return {
      ok: false as const,
      error: `บันทึกสมาคมสำเร็จแล้ว แต่บันทึกสีฟ้อนต์ไม่สำเร็จ: ${themeTextError.message}`,
    };
  }

  revalidatePath('/smartassociation', 'layout');
  revalidatePath(`/a/${rpcResult.slug}`);
  return {
    ok: true as const,
    associationId: rpcResult.associationId,
    slug: rpcResult.slug,
  };
}
export async function updateOnboardingLogoAction(
  associationId: string,
  logoUrl: string,
  slug?: string
) {
  const idCheck = z.string().uuid().safeParse(associationId);
  const urlCheck = optUrl.safeParse(logoUrl);
  if (!idCheck.success || !urlCheck.success || !urlCheck.data) {
    return { ok: false as const, error: 'ข้อมูลลิงก์โลโก้ไม่ถูกต้อง' };
  }

  const supabase = await createClient();
  const { data: userRes } = await supabase.auth.getUser();
  if (!userRes.user) {
    return { ok: false as const, error: 'กรุณาเข้าสู่ระบบก่อนบันทึกข้อมูล' };
  }

  const { data: membership } = await supabase
    .schema('assoc')
    .from('association_memberships')
    .select('role')
    .eq('association_id', idCheck.data)
    .eq('user_id', userRes.user.id)
    .eq('is_active', true)
    .in('role', ['ADMIN', 'PRESIDENT'])
    .maybeSingle();

  if (!membership) {
    return { ok: false as const, error: 'ไม่มีสิทธิ์อัปเดตโลโก้ของสมาคมนี้' };
  }

  const { error } = await supabase
    .schema('assoc')
    .from('associations')
    .update({ logo_url: urlCheck.data })
    .eq('id', idCheck.data);

  if (error) {
    return { ok: false as const, error: error.message };
  }

  revalidatePath('/smartassociation', 'layout');
  if (slug) revalidatePath(`/a/${slug}`);
  return { ok: true as const };
}