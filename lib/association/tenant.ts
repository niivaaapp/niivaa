// lib/association/tenant.ts
// ฟังก์ชันฝั่ง Server เท่านั้น (ห้าม import ไฟล์นี้ใน 'use client' component)
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/utils/supabase/server';
import { buildThemeCssVars } from './theme-utils';
import {
  THEME_PRESETS,
  type AssocRole,
  type LogoBgMode,
} from './theme-presets';

// Re-export จาก ./slug เพื่อให้โค้ดฝั่ง Server ที่ import จากไฟล์นี้ยังใช้งานได้เหมือนเดิม
// (ฝั่ง 'use client' ให้ import จาก '@/lib/association/slug' โดยตรง)
export {
  RESERVED_ASSOC_SLUGS,
  sanitizeSlugTyping,
  validateAssocSlug,
  assocHref,
} from './slug';

export async function requireAssociationTenant(
  rawSlug: string,
  options?: { allowMember?: boolean; requireCompleted?: boolean }
) {
  const allowMember = options?.allowMember ?? false;
  const requireCompleted = options?.requireCompleted ?? true;
  const cleanSlug = decodeURIComponent(rawSlug).trim().toLowerCase();

  const supabase = await createClient();
  const { data: userRes, error: authErr } = await supabase.auth.getUser();
  if (authErr || !userRes.user) {
    redirect(
      `/login?app=association&next=${encodeURIComponent(
        `/smartassociation/${cleanSlug}/dashboard`
      )}`
    );
  }

  const db = supabase.schema('assoc');

  const { data: assoc, error: assocErr } = await db
    .from('associations')
    .select(
      'id, slug, name_th, name_en, logo_url, logo_bg_mode, onboarding_completed_at'
    )
    .eq('slug', cleanSlug)
    .maybeSingle();

  if (assocErr) {
    throw new Error(`โหลดข้อมูลสมาคมไม่สำเร็จ: ${assocErr.message}`);
  }
  if (!assoc) {
    notFound();
  }

  const { data: membership, error: memErr } = await db
    .from('association_memberships')
    .select('role, is_active')
    .eq('association_id', assoc.id)
    .eq('user_id', userRes.user.id)
    .eq('is_active', true)
    .maybeSingle();

  if (memErr) {
    throw new Error(`ตรวจสอบสิทธิ์สมาคมไม่สำเร็จ: ${memErr.message}`);
  }
  if (!membership) {
    redirect(`/smartassociation?denied=${encodeURIComponent(assoc.slug)}`);
  }

  if (requireCompleted && !assoc.onboarding_completed_at) {
    redirect(
      `/smartassociation/onboarding?slug=${encodeURIComponent(assoc.slug)}`
    );
  }

  const role = membership.role as AssocRole;
  if (!allowMember && role === 'MEMBER') {
    redirect(`/smartassociation/${encodeURIComponent(assoc.slug)}/dashboard`);
  }

  const { data: themeRow, error: themeErr } = await db
    .from('association_themes')
    .select(
      'bg_primary, bg_modal, border_accent, btn_primary, text_primary, text_modal'
    )
    .eq('association_id', assoc.id)
    .maybeSingle();

  if (themeErr) {
    console.error(
      'requireAssociationTenant association_themes error:',
      themeErr.message
    );
  }

  const fallback = THEME_PRESETS[0];
  const theme = {
    bgPrimary: themeRow?.bg_primary || fallback.bgPrimary,
    bgModal: themeRow?.bg_modal || fallback.bgModal,
    borderAccent: themeRow?.border_accent || fallback.borderAccent,
    btnPrimary: themeRow?.btn_primary || fallback.btnPrimary,
    textPrimary: themeRow?.text_primary || fallback.textPrimary || '#FFFFFF',
    textModal: themeRow?.text_modal || fallback.textModal || '#FFFFFF',
  };

  return {
    supabase,
    db,
    user: userRes.user,
    role,
    association: {
      id: assoc.id as string,
      slug: assoc.slug as string,
      name_th: assoc.name_th as string,
      name_en: (assoc.name_en as string | null) ?? null,
      logo_url: (assoc.logo_url as string | null) ?? null,
      logo_bg_mode: (assoc.logo_bg_mode ?? 'WHITE_CIRCLE') as LogoBgMode,
      onboarding_completed_at:
        (assoc.onboarding_completed_at as string | null) ?? null,
    },
    theme,
    cssVars: buildThemeCssVars(theme),
  };
}