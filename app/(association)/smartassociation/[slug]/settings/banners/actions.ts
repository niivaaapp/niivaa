// app/(association)/smartassociation/[slug]/settings/banners/actions.ts
'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/utils/supabase/server';

const optUrl = z
  .string()
  .trim()
  .refine(
    (v) =>
      !v ||
      (v.startsWith('/') && !v.startsWith('//')) ||
      /^https?:\/\//i.test(v),
    'ลิงก์ต้องขึ้นต้นด้วย /, http:// หรือ https://'
  )
  .optional()
  .or(z.literal(''));

const ALLOWED_POSITIONS = [
  '50% 50%',
  '50% 20%',
  '50% 80%',
  '20% 50%',
  '80% 50%',
] as const;

const bannerSchema = z.object({
  associationId: z.string().uuid(),
  bannerId: z.string().uuid().optional().or(z.literal('')),
  displayZone: z.enum(['PUBLIC_HERO', 'DASHBOARD_TOP', 'BOTH']),
  mode: z.enum(['STUDIO_TEMPLATE', 'UPLOAD_IMAGE']),
  templateKey: z.string().trim().max(60).optional().or(z.literal('')),
  title: z.string().trim().min(2, 'กรุณาระบุหัวข้อแบนเนอร์อย่างน้อย 2 ตัวอักษร').max(160),
  subtitle: z.string().trim().max(320).optional().or(z.literal('')),
  badgeText: z.string().trim().max(80).optional().or(z.literal('')),
  imageUrl: optUrl,
  mobileImageUrl: optUrl,
  objectPosition: z.enum(ALLOWED_POSITIONS).default('50% 50%'),
  overlayOpacity: z.number().min(0).max(0.9).default(0.45),
  eventId: z.string().uuid().optional().or(z.literal('')),
  ctaLabel: z.string().trim().max(60).optional().or(z.literal('')),
  ctaUrl: optUrl,
  startAt: z.string().trim().optional().or(z.literal('')),
  endAt: z.string().trim().optional().or(z.literal('')),
  priority: z.number().int().min(0).max(999).default(10),
  isActive: z.boolean().default(true),
});

export type BannerPayload = z.infer<typeof bannerSchema>;

const toggleSchema = z.object({
  associationId: z.string().uuid(),
  bannerId: z.string().uuid(),
  isActive: z.boolean(),
});

const deleteSchema = z.object({
  associationId: z.string().uuid(),
  bannerId: z.string().uuid(),
});

/** แปลงค่าจาก input datetime-local (YYYY-MM-DDTHH:mm) เป็น TIMESTAMPTZ โซน Asia/Bangkok */
function toBangkokTimestamptz(raw?: string): string | null | undefined {
  const val = raw?.trim() ?? '';
  if (!val) return null;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(val)) return undefined;
  const iso = `${val}:00+07:00`;
  if (Number.isNaN(new Date(iso).getTime())) return undefined;
  return iso;
}

async function assertCanManageBanners(associationId: string) {
  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) {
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

  if (
    !member?.is_active ||
    !['ADMIN', 'PRESIDENT', 'SECRETARY'].includes(member.role)
  ) {
    return { ok: false as const, error: 'คุณไม่มีสิทธิ์จัดการแบนเนอร์ของสมาคมนี้' };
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

function revalidateBannerPaths(slug: string) {
  revalidatePath(`/smartassociation/${slug}/settings/banners`);
  revalidatePath(`/smartassociation/${slug}/dashboard`);
  revalidatePath(`/a/${slug}`);
}

export async function saveBannerAction(raw: BannerPayload) {
  const parsed = bannerSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? 'ข้อมูลแบนเนอร์ไม่ถูกต้อง',
    };
  }
  const d = parsed.data;

  if (d.mode === 'UPLOAD_IMAGE' && !d.imageUrl) {
    return {
      ok: false as const,
      error: 'กรุณาระบุ URL ภาพแบนเนอร์ หรือเปลี่ยนเป็นโหมด Banner Studio',
    };
  }

  const startAt = toBangkokTimestamptz(d.startAt);
  const endAt = toBangkokTimestamptz(d.endAt);
  if (startAt === undefined || endAt === undefined) {
    return { ok: false as const, error: 'รูปแบบวัน–เวลาที่กำหนดไม่ถูกต้อง' };
  }
  if (startAt && endAt && new Date(endAt).getTime() < new Date(startAt).getTime()) {
    return {
      ok: false as const,
      error: 'เวลาสิ้นสุดการแสดงต้องไม่น้อยกว่าเวลาเริ่มต้น',
    };
  }

  const guard = await assertCanManageBanners(d.associationId);
  if (!guard.ok) return guard;

  // ตรวจยืนยันว่า eventId (ถ้าเลือก) อยู่ในสมาคมเดียวกันจริง
  if (d.eventId) {
    const { data: ev, error: evErr } = await guard.db
      .from('association_events')
      .select('id')
      .eq('id', d.eventId)
      .eq('association_id', d.associationId)
      .maybeSingle();

    if (evErr) return { ok: false as const, error: evErr.message };
    if (!ev) {
      return { ok: false as const, error: 'ไม่พบกิจกรรมที่เลือกในสมาคมนี้' };
    }
  }

  const record = {
    display_zone: d.displayZone,
    mode: d.mode,
    template_key:
      d.mode === 'STUDIO_TEMPLATE' ? d.templateKey || 'welcome-default' : null,
    title: d.title,
    subtitle: d.subtitle || null,
    badge_text: d.badgeText || null,
    image_url: d.mode === 'UPLOAD_IMAGE' ? d.imageUrl || null : null,
    mobile_image_url:
      d.mode === 'UPLOAD_IMAGE' ? d.mobileImageUrl || null : null,
    object_position: d.objectPosition,
    overlay_opacity: Math.round(d.overlayOpacity * 100) / 100,
    event_id: d.eventId || null,
    cta_label: d.ctaLabel || null,
    cta_url: d.ctaUrl || null,
    start_at: startAt,
    end_at: endAt,
    priority: d.priority,
    is_active: d.isActive,
    updated_at: new Date().toISOString(),
  };

  if (d.bannerId) {
    const { data: updated, error } = await guard.db
      .from('association_banners')
      .update(record)
      .eq('id', d.bannerId)
      .eq('association_id', d.associationId)
      .select('id')
      .maybeSingle();
    if (error) return { ok: false as const, error: error.message };
    if (!updated) {
      return { ok: false as const, error: 'ไม่พบแบนเนอร์ที่ต้องการแก้ไขในสมาคมนี้' };
    }
  } else {
    const { error } = await guard.db
      .from('association_banners')
      .insert({ association_id: d.associationId, ...record });
    if (error) return { ok: false as const, error: error.message };
  }

  revalidateBannerPaths(guard.slug);
  return { ok: true as const };
}

export async function toggleBannerActiveAction(raw: z.infer<typeof toggleSchema>) {
  const parsed = toggleSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false as const, error: 'พารามิเตอร์ไม่ถูกต้อง' };
  }
  const d = parsed.data;

  const guard = await assertCanManageBanners(d.associationId);
  if (!guard.ok) return guard;

  const { data: updated, error } = await guard.db
    .from('association_banners')
    .update({ is_active: d.isActive, updated_at: new Date().toISOString() })
    .eq('id', d.bannerId)
    .eq('association_id', d.associationId)
    .select('id')
    .maybeSingle();

  if (error) return { ok: false as const, error: error.message };
  if (!updated) {
    return { ok: false as const, error: 'ไม่พบแบนเนอร์ในสมาคมนี้' };
  }

  revalidateBannerPaths(guard.slug);
  return { ok: true as const };
}

export async function deleteBannerAction(raw: z.infer<typeof deleteSchema>) {
  const parsed = deleteSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false as const, error: 'พารามิเตอร์ไม่ถูกต้อง' };
  }
  const d = parsed.data;

  const guard = await assertCanManageBanners(d.associationId);
  if (!guard.ok) return guard;

  const { data: deleted, error } = await guard.db
    .from('association_banners')
    .delete()
    .eq('id', d.bannerId)
    .eq('association_id', d.associationId)
    .select('id')
    .maybeSingle();

  if (error) return { ok: false as const, error: error.message };
  if (!deleted) {
    return { ok: false as const, error: 'ไม่พบแบนเนอร์ที่ต้องการลบในสมาคมนี้' };
  }

  revalidateBannerPaths(guard.slug);
  return { ok: true as const };
}