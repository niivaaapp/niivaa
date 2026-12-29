// app/(association)/smartassociation/[slug]/settings/actions.ts
'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/utils/supabase/server';

const hexSchema = z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'รหัสสีไม่ถูกต้อง');
const optUrl = z
  .string()
  .trim()
  .refine(
    (v) => !v || /^https?:\/\//i.test(v) || v.startsWith('/'),
    'URL ต้องขึ้นต้นด้วย http:// หรือ https://'
  )
  .optional()
  .or(z.literal(''));

async function assertCanEditAssoc(
  associationId: string,
  allowedRoles = ['ADMIN', 'PRESIDENT']
) {
  const supabase = await createClient();
  const { data: authData, error: authErr } = await supabase.auth.getUser();
  if (authErr || !authData.user) {
    return { ok: false as const, error: 'กรุณาเข้าสู่ระบบ' };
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
    return { ok: false as const, error: 'คุณไม่มีสิทธิ์แก้ไขข้อมูลในส่วนนี้' };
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

  return { ok: true as const, supabase: db, slug: assoc.slug as string };
}

const profileSchema = z.object({
  associationId: z.string().uuid(),
  nameTh: z.string().trim().min(3),
  nameEn: z.string().trim().optional().or(z.literal('')),
  shortNameTh: z.string().trim().max(20).optional().or(z.literal('')),
  slug: z.string().trim().min(3).regex(/^[a-z0-9-]+$/),
  assocType: z.enum(['RETIRED', 'EXECUTIVE', 'ALUMNI', 'CLUB', 'GENERAL']),
  isRegisteredJuristic: z.boolean(),
  registrationNo: z.string().trim().optional().or(z.literal('')),
  taxId: z
    .string()
    .trim()
    .refine((v) => !v || /^\d{13}$/.test(v), 'ต้องเป็นตัวเลข 13 หลัก')
    .optional()
    .or(z.literal('')),
  foundedDate: z.string().trim().optional().or(z.literal('')),
  visionMotto: z.string().trim().optional().or(z.literal('')),
  addressLine: z.string().trim().optional().or(z.literal('')),
  subdistrict: z.string().trim().optional().or(z.literal('')),
  district: z.string().trim().optional().or(z.literal('')),
  province: z.string().trim().optional().or(z.literal('')),
  postalCode: z.string().trim().max(5).optional().or(z.literal('')),
  phone: z.string().trim().optional().or(z.literal('')),
  email: z.string().trim().email('อีเมลไม่ถูกต้อง').optional().or(z.literal('')),
  lineOaId: z.string().trim().optional().or(z.literal('')),
  lineOaQrUrl: optUrl,
  facebookUrl: optUrl,
  websiteUrl: optUrl,
  mapUrl: optUrl,
  fiscalYearStartMonth: z.union([z.literal(1), z.literal(10)]),
  defaultDigitMode: z.enum(['ARABIC', 'THAI']),
  publicShowMemberCnt: z.boolean(),
  publicShowFinanceSum: z.boolean(),
});

export async function updateAssociationProfileAction(
  raw: z.infer<typeof profileSchema>
) {
  const parsed = profileSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? 'ข้อมูลไม่ถูกต้อง',
    };
  }
  const d = parsed.data;

  const guard = await assertCanEditAssoc(d.associationId, [
    'ADMIN',
    'PRESIDENT',
    'SECRETARY',
  ]);
  if (!guard.ok) return guard;

  const { error } = await guard.supabase
    .from('associations')
    .update({
      name_th: d.nameTh,
      name_en: d.nameEn || null,
      short_name_th: d.shortNameTh || null,
      slug: d.slug,
      assoc_type: d.assocType,
      is_registered_juristic: d.isRegisteredJuristic,
      registration_no: d.isRegisteredJuristic ? d.registrationNo || null : null,
      tax_id: d.taxId || null,
      founded_date: d.foundedDate || null,
      vision_motto: d.visionMotto || null,
      address_line: d.addressLine || null,
      subdistrict: d.subdistrict || null,
      district: d.district || null,
      province: d.province || null,
      postal_code: d.postalCode || null,
      phone: d.phone || null,
      email: d.email || null,
      line_oa_id: d.lineOaId || null,
      line_oa_qr_url: d.lineOaQrUrl || null,
      facebook_url: d.facebookUrl || null,
      website_url: d.websiteUrl || null,
      map_url: d.mapUrl || null,
      fiscal_year_start_month: d.fiscalYearStartMonth,
      default_digit_mode: d.defaultDigitMode,
      public_show_member_cnt: d.publicShowMemberCnt,
      public_show_finance_sum: d.publicShowFinanceSum,
      updated_at: new Date().toISOString(),
    })
    .eq('id', d.associationId);

  if (error) {
    if (error.code === '23505') {
      return {
        ok: false as const,
        error: `URL Slug "${d.slug}" ถูกใช้งานแล้ว กรุณาเปลี่ยนชื่ออื่น`,
      };
    }
    return { ok: false as const, error: error.message };
  }

  revalidatePath('/smartassociation', 'layout');
  revalidatePath(`/smartassociation/${guard.slug}`, 'layout');
  revalidatePath(`/a/${guard.slug}`);
  if (d.slug !== guard.slug) {
    revalidatePath(`/smartassociation/${d.slug}`, 'layout');
    revalidatePath(`/a/${d.slug}`);
  }
  return { ok: true as const };
}

const themeLogoSchema = z.object({
  associationId: z.string().uuid(),
  logoUrl: optUrl,
  logoBgMode: z.enum(['TRANSPARENT', 'WHITE_CIRCLE', 'WHITE_ROUNDED']),
  sealImageUrl: optUrl,
  presetKey: z.string().trim(),
  bgPrimary: hexSchema,
  bgModal: hexSchema,
  borderAccent: hexSchema,
  btnPrimary: hexSchema,
  textPrimary: hexSchema.optional(),
  textModal: hexSchema.optional(),
});

export async function updateThemeAndLogoAction(
  raw: z.infer<typeof themeLogoSchema>
) {
  const parsed = themeLogoSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? 'ค่าสีไม่ถูกต้อง',
    };
  }
  const d = parsed.data;

  const guard = await assertCanEditAssoc(d.associationId, [
    'ADMIN',
    'PRESIDENT',
  ]);
  if (!guard.ok) return guard;

  const now = new Date().toISOString();
  const { error: assocErr } = await guard.supabase
    .from('associations')
    .update({
      logo_url: d.logoUrl || null,
      logo_bg_mode: d.logoBgMode,
      seal_image_url: d.sealImageUrl || null,
      updated_at: now,
    })
    .eq('id', d.associationId);
  if (assocErr) return { ok: false as const, error: assocErr.message };

  // ใส่ text_primary / text_modal เฉพาะเมื่อฝั่ง client ส่งมา เพื่อไม่ทับค่าเดิมในฐานข้อมูล
  const themePayload: Record<string, string> = {
    association_id: d.associationId,
    preset_key: d.presetKey,
    bg_primary: d.bgPrimary.toUpperCase(),
    bg_modal: d.bgModal.toUpperCase(),
    border_accent: d.borderAccent.toUpperCase(),
    btn_primary: d.btnPrimary.toUpperCase(),
    updated_at: now,
  };
  if (d.textPrimary) themePayload.text_primary = d.textPrimary.toUpperCase();
  if (d.textModal) themePayload.text_modal = d.textModal.toUpperCase();

  const { error: themeErr } = await guard.supabase
    .from('association_themes')
    .upsert(themePayload, { onConflict: 'association_id' });
  if (themeErr) return { ok: false as const, error: themeErr.message };

  revalidatePath('/smartassociation', 'layout');
  revalidatePath(`/smartassociation/${guard.slug}`, 'layout');
  revalidatePath(`/a/${guard.slug}`);
  return { ok: true as const };
}

const boardSchema = z.object({
  associationId: z.string().uuid(),
  boardTermId: z.string().uuid().optional().or(z.literal('')),
  termLabel: z.string().trim().min(2),
  startDate: z.string().trim().min(10),
  endDate: z.string().trim().min(10),
  presidentName: z.string().trim().min(2),
  presidentPhone: z.string().trim().optional().or(z.literal('')),
  presidentEmail: z
    .string()
    .trim()
    .email('อีเมลนายกฯ ไม่ถูกต้อง')
    .optional()
    .or(z.literal('')),
  presidentSigUrl: optUrl,
  treasurerName: z.string().trim().optional().or(z.literal('')),
  treasurerSigUrl: optUrl,
  secretaryName: z.string().trim().optional().or(z.literal('')),
  secretarySigUrl: optUrl,
  auditorName: z.string().trim().optional().or(z.literal('')),
  bankSignRule: z.string().trim().optional().or(z.literal('')),
});

export async function updateCurrentBoardTermAction(
  raw: z.infer<typeof boardSchema>
) {
  const parsed = boardSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? 'ข้อมูลกรรมการไม่ครบ',
    };
  }
  const d = parsed.data;

  const guard = await assertCanEditAssoc(d.associationId, [
    'ADMIN',
    'PRESIDENT',
  ]);
  if (!guard.ok) return guard;

  const payload = {
    association_id: d.associationId,
    term_label: d.termLabel,
    start_date: d.startDate,
    end_date: d.endDate,
    is_current: true,
    president_name: d.presidentName,
    president_phone: d.presidentPhone || null,
    president_email: d.presidentEmail || null,
    president_sig_url: d.presidentSigUrl || null,
    treasurer_name: d.treasurerName || null,
    treasurer_sig_url: d.treasurerSigUrl || null,
    secretary_name: d.secretaryName || null,
    secretary_sig_url: d.secretarySigUrl || null,
    auditor_name: d.auditorName || null,
    bank_sign_rule: d.bankSignRule || null,
  };

  if (d.boardTermId) {
    const { data: updated, error } = await guard.supabase
      .from('board_terms')
      .update(payload)
      .eq('id', d.boardTermId)
      .eq('association_id', d.associationId)
      .select('id')
      .maybeSingle();

    if (error) return { ok: false as const, error: error.message };
    if (!updated) {
      return { ok: false as const, error: 'ไม่พบข้อมูลวาระกรรมการในสมาคมนี้' };
    }
  } else {
    const { error } = await guard.supabase.from('board_terms').insert(payload);
    if (error) return { ok: false as const, error: error.message };
  }

  revalidatePath(`/smartassociation/${guard.slug}/settings/profile`);
  revalidatePath(`/smartassociation/${guard.slug}/dashboard`);
  revalidatePath(`/a/${guard.slug}`);
  return { ok: true as const };
}