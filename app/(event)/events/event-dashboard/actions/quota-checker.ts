'use server';

import { createClient } from '@/utils/supabase/server';

export async function checkAttendeeQuota(eventId: string) {
  try {
    const supabase = await createClient();

    // 1. ดึง org_id, title และ meta_data (รองรับ Per-Event Override)
    const { data: event, error: eventError } = await supabase
      .from('events')
      .select('org_id, title, meta_data')
      .eq('id', eventId)
      .single();

    if (eventError || !event) {
      throw new Error('ไม่พบข้อมูลอีเวนต์');
    }

    const meta = (
      event.meta_data && typeof event.meta_data === 'object' ? event.meta_data : {}
    ) as Record<string, any>;

    // ตรวจค่า Override เฉพาะงานนี้ (-1 / 'unlimited' = ไม่จำกัด, ตัวเลขบวก = กำหนดเพดานใหม่)
    const rawOverride = meta.max_attendees_override;
    let overrideLimit: number | null = null;

    if (
      rawOverride === -1 ||
      rawOverride === '-1' ||
      rawOverride === 'unlimited' ||
      meta.unlimited_attendees === true
    ) {
      overrideLimit = -1;
    } else if (rawOverride !== null && rawOverride !== undefined && rawOverride !== '') {
      const parsed = Number(rawOverride);
      if (Number.isFinite(parsed) && parsed > 0) {
        overrideLimit = Math.floor(parsed);
      }
    }

    if (overrideLimit === null && !event.org_id) {
      throw new Error('ไม่พบข้อมูลองค์กรของอีเวนต์นี้');
    }

    // 2. หา Subscription ปัจจุบันขององค์กรที่ยังไม่หมดอายุ
    // หมายเหตุ: หากorg_id เดียวกันมีหลายแอป แนะนำเพิ่มตัวกรอง app_id หลังยืนยัน UUID จากตาราง public.apps
    let maxAttendees = 20; // ค่าเริ่มต้น (Fallback)
    let tier = 'free';

    if (event.org_id) {
      const nowIso = new Date().toISOString();
      const { data: sub, error: subError } = await supabase
        .from('subscriptions')
        .select(`
          status,
          valid_until,
          plans (
            app_id,
            tier,
            features
          )
        `)
        .eq('org_id', event.org_id)
        .eq('status', 'active')
        .gt('valid_until', nowIso)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (subError) {
        console.error('Subscription lookup error:', subError);
      }

      const planData = sub?.plans
        ? Array.isArray(sub.plans)
          ? sub.plans[0]
          : sub.plans
        : null;

      if (planData && typeof planData === 'object') {
        const planTier = String(planData.tier || 'free').toLowerCase();
        tier = planTier;

        const features = (
          planData.features && typeof planData.features === 'object'
            ? planData.features
            : {}
        ) as { max_attendees?: number | null };

        if (
          typeof features.max_attendees === 'number' &&
          Number.isFinite(features.max_attendees) &&
          (features.max_attendees === -1 || features.max_attendees >= 0)
        ) {
          maxAttendees = Math.floor(features.max_attendees);
        } else if (planTier === 'premium') {
          maxAttendees = 999999; // แผน Premium ที่ยังไม่ระบุ max_attendees ใน features
        }
      }
    }

    // 3. นำค่า Override เฉพาะงานมาทับ (ถ้ามี)
    const isOverride = overrideLimit !== null;
    if (isOverride) {
      maxAttendees = overrideLimit as number;
    }

    // 4. นับจำนวนผู้เข้าร่วมปัจจุบันในอีเวนต์นี้
    const { count, error: countError } = await supabase
      .from('event_attendees')
      .select('id', { count: 'exact', head: true })
      .eq('event_id', eventId);

    if (countError) {
      throw new Error(`นับจำนวนผู้เข้าร่วมไม่สำเร็จ: ${countError.message}`);
    }

    const currentCount = count || 0;
    const isFull = maxAttendees !== -1 && currentCount >= maxAttendees; // -1 = ไม่จำกัด

    return {
      success: true,
      allowed: !isFull,
      currentCount,
      maxAttendees,
      remaining: maxAttendees === -1 ? null : Math.max(0, maxAttendees - currentCount),
      eventName: event.title,
      tier,
      isOverride,
    };
  } catch (error: any) {
    console.error('Gatekeeper Error:', error);
    return { success: false, error: error.message };
  }
}