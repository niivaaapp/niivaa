// lib/association/survey-actions.ts
'use server';

import crypto from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/utils/supabase/server';
import { requireAssociationTenant } from '@/lib/association/tenant';
import {
  createAssocAdminClient,
  createStorageAdminClient,
} from '@/lib/association/supabase-admin';
import {
  createSurveySessionToken,
  hashSurveyPin,
  verifySurveyPin,
  verifySurveySessionToken,
} from '@/lib/association/survey-pin';
import {
  getSurveyCookieName,
  normalizeSurveyConfig,
} from '@/lib/association/survey-data';
import type {
  AttendanceStatus,
  GenderCode,
  RoomType,
  SurveyCompanionDTO,
  TravelMode,
} from '@/lib/association/survey-types';

const BANNER_BUCKET = 'assoc-event-banners';

// Rate limit ระดับ instance (ช่วยชะลอการเดา PIN 4 หลัก; หากขึ้น production ที่มีหลาย instance แนะนำเสริมด้วย Redis/DB table)
const pinAttempts = new Map<string, { count: number; resetAt: number }>();
const PIN_MAX_ATTEMPTS = 8;
const PIN_WINDOW_MS = 10 * 60 * 1000;

function checkPinRateLimit(key: string): { allowed: boolean; waitMinutes?: number } {
  const now = Date.now();
  if (pinAttempts.size > 500) {
    for (const [k, v] of pinAttempts.entries()) {
      if (v.resetAt < now) pinAttempts.delete(k);
    }
  }
  const cur = pinAttempts.get(key);
  if (!cur || cur.resetAt < now) return { allowed: true };
  if (cur.count >= PIN_MAX_ATTEMPTS) {
    return { allowed: false, waitMinutes: Math.max(1, Math.ceil((cur.resetAt - now) / 60000)) };
  }
  return { allowed: true };
}

function recordPinFailure(key: string) {
  const now = Date.now();
  const cur = pinAttempts.get(key);
  if (!cur || cur.resetAt < now) {
    pinAttempts.set(key, { count: 1, resetAt: now + PIN_WINDOW_MS });
  } else {
    cur.count += 1;
  }
}

function detectImageExtension(buf: Buffer, mime: string): string | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return 'png';
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  if (mime === 'image/jpeg') return 'jpg';
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  return null;
}

function revalidateSurveyPaths(slug: string, eventId: string) {
  revalidatePath(`/a/${slug}/events/${eventId}/survey`);
  revalidatePath(`/smartassociation/${slug}/events/${eventId}/survey`);
  revalidatePath(`/smartassociation/${slug}/print/event-survey/${eventId}`);
}

/**
 * 1) ตรวจสอบ PIN 4 หลัก แล้วออก httpOnly cookie ปลดล็อกเฉพาะแบบสำรวจนี้
 */
export async function verifyEventSurveyPinAction(
  slug: string,
  eventId: string,
  pin: string
): Promise<{ ok: boolean; error?: string }> {
  const cleanPin = pin.trim();
  if (!/^\d{4}$/.test(cleanPin)) {
    return { ok: false, error: 'กรุณากรอกรหัส PIN เป็นตัวเลข 4 หลัก' };
  }

  const hdrs = await headers();
  const ip = hdrs.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  const rateKey = `${eventId}:${ip}`;
  const limit = checkPinRateLimit(rateKey);
  if (!limit.allowed) {
    return {
      ok: false,
      error: `ลองกรอกรหัสผิดเกินจำนวนครั้งที่กำหนด กรุณารอประมาณ ${limit.waitMinutes} นาที`,
    };
  }

  const adminDb = createAssocAdminClient();
  const { data: assoc } = await adminDb
    .from('associations')
    .select('id')
    .eq('slug', slug)
    .maybeSingle();
  if (!assoc) return { ok: false, error: 'ไม่พบข้อมูลชมรม/สมาคม' };

  const { data: survey } = await adminDb
    .from('event_surveys')
    .select('id, pin_code_hash, pin_enabled, access_mode, is_open')
    .eq('association_id', assoc.id)
    .eq('event_id', eventId)
    .maybeSingle();

  if (!survey) return { ok: false, error: 'ยังไม่ได้เปิดแบบสำรวจสำหรับกิจกรรมนี้' };
  if (survey.access_mode === 'EMAIL_ONLY' || !survey.pin_enabled) {
    return { ok: false, error: 'แบบสำรวจนี้ไม่ได้เปิดใช้งานรหัส PIN กรุณาเข้าสู่ระบบด้วยอีเมล' };
  }
  if (!survey.pin_code_hash) {
    return { ok: false, error: 'แอดมินยังไม่ได้ตั้งค่ารหัส PIN 4 หลักสำหรับแบบสำรวจนี้' };
  }

  if (!verifySurveyPin(cleanPin, survey.pin_code_hash)) {
    recordPinFailure(rateKey);
    return { ok: false, error: 'รหัส PIN 4 หลักไม่ถูกต้อง กรุณาตรวจสอบกับแอดมินอีกครั้ง' };
  }

  pinAttempts.delete(rateKey);
  const token = createSurveySessionToken(survey.id, 60 * 60 * 6);
  const cookieStore = await cookies();
  cookieStore.set(getSurveyCookieName(survey.id), token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 6,
  });

  revalidatePath(`/a/${slug}/events/${eventId}/survey`);
  return { ok: true };
}

/** ออกจากโหมดปลดล็อก PIN บนเครื่องที่ใช้ร่วมกัน */
export async function lockEventSurveySessionAction(
  slug: string,
  eventId: string,
  surveyId: string
): Promise<{ ok: boolean }> {
  const cookieStore = await cookies();
  cookieStore.delete(getSurveyCookieName(surveyId));
  revalidatePath(`/a/${slug}/events/${eventId}/survey`);
  return { ok: true };
}

export interface SubmitSurveyPayload {
  memberId: string;
  attendanceStatus: AttendanceStatus;
  travelMode: TravelMode | null;
  travelPickupPoint: string | null;
  carpoolGroupNote: string | null;
  hotelNeeded: boolean;
  roomType: RoomType | null;
  roommateMemberId: string | null;
  roommateNote: string | null;
  shirtSize: string | null;
  companions: SurveyCompanionDTO[];
  memberNote: string | null;
  newQuestionMessage: string | null;
}

/**
 * 2) บันทึก/แก้ไขคำตอบแบบสำรวจ (ตรวจ PIN cookie หรือ Email login ฝั่งเซิร์ฟเวอร์เสมอ)
 */
export async function submitEventSurveyResponseAction(
  slug: string,
  eventId: string,
  payload: SubmitSurveyPayload
): Promise<{ ok: boolean; error?: string; estimatedFee?: number }> {
  if (!payload.memberId) return { ok: false, error: 'กรุณาเลือกรายชื่อสมาชิกก่อนบันทึก' };

  const adminDb = createAssocAdminClient();
  const { data: assoc } = await adminDb
    .from('associations')
    .select('id')
    .eq('slug', slug)
    .maybeSingle();
  if (!assoc) return { ok: false, error: 'ไม่พบข้อมูลชมรม/สมาคม' };

  const [surveyRes, eventRes, memberRes] = await Promise.all([
    adminDb
      .from('event_surveys')
      .select('id, access_mode, is_open, deadline_at, allow_self_edit, config')
      .eq('association_id', assoc.id)
      .eq('event_id', eventId)
      .maybeSingle(),
    adminDb
      .from('association_events')
      .select('id, registration_fee')
      .eq('association_id', assoc.id)
      .eq('id', eventId)
      .maybeSingle(),
    adminDb
      .from('members')
      .select('id, email')
      .eq('association_id', assoc.id)
      .eq('id', payload.memberId)
      .maybeSingle(),
  ]);

  const survey = surveyRes.data;
  if (!survey) return { ok: false, error: 'ไม่พบแบบสำรวจของกิจกรรมนี้' };
  if (!eventRes.data) return { ok: false, error: 'ไม่พบกิจกรรมนี้ในระบบ' };
  if (!memberRes.data) return { ok: false, error: 'ไม่พบรายชื่อสมาชิกในชมรมนี้' };

  // ตรวจสิทธิ์การเข้าถึง (PIN cookie / Email ของสมาชิก / แอดมิน)
  const cookieStore = await cookies();
  const pinToken = cookieStore.get(getSurveyCookieName(survey.id))?.value;
  const hasValidPin = verifySurveySessionToken(pinToken, survey.id);

  const supabaseUser = await createClient();
  const { data: authRes } = await supabaseUser.auth.getUser();
  const userId = authRes.user?.id ?? null;
  const userEmail = authRes.user?.email?.toLowerCase() ?? null;

  let isAdmin = false;
  if (userId) {
    const { data: staff } = await adminDb
      .from('association_memberships')
      .select('role')
      .eq('association_id', assoc.id)
      .eq('user_id', userId)
      .eq('is_active', true)
      .neq('role', 'MEMBER')
      .maybeSingle();
    isAdmin = Boolean(staff);
  }

  const emailMatched = Boolean(
    userEmail && memberRes.data.email && memberRes.data.email.toLowerCase() === userEmail
  );

  const authMethod: 'PIN' | 'EMAIL' | 'ADMIN' | null = isAdmin
    ? 'ADMIN'
    : emailMatched
    ? 'EMAIL'
    : survey.access_mode !== 'EMAIL_ONLY' && hasValidPin
    ? 'PIN'
    : null;

  if (!authMethod) {
    return {
      ok: false,
      error: 'เซสชันหมดอายุหรือยังไม่ได้ยืนยันตัวตน กรุณากรอกรหัส PIN 4 หลักใหม่อีกครั้ง',
    };
  }

  if (!isAdmin) {
    if (!survey.is_open) return { ok: false, error: 'แบบสำรวจนี้ปิดรับคำตอบแล้ว' };
    if (survey.deadline_at && new Date(survey.deadline_at).getTime() < Date.now()) {
      return { ok: false, error: 'เลยกำหนดเวลาการตอบแบบสำรวจแล้ว' };
    }
  }

  const { data: existingRow } = await adminDb
    .from('event_survey_responses')
    .select('id')
    .eq('survey_id', survey.id)
    .eq('member_id', payload.memberId)
    .maybeSingle();

  if (existingRow && !isAdmin && !survey.allow_self_edit) {
    return { ok: false, error: 'ท่านได้ส่งคำตอบแล้ว และผู้จัดงานปิดการแก้ไขด้วยตนเอง กรุณาติดต่อแอดมิน' };
  }

  const cfg = normalizeSurveyConfig(survey.config);
  const attending = payload.attendanceStatus === 'ATTENDING';
  const cleanCompanions =
    attending && cfg.allow_companions
      ? payload.companions
          .slice(0, cfg.max_companions)
          .map((c) => ({
            full_name: c.full_name.trim(),
            relationship:
              c.relationship === 'FAMILY' || c.relationship === 'OTHER' ? c.relationship : 'SPOUSE',
            gender: (c.gender === 'M' || c.gender === 'F' || c.gender === 'OTHER'
              ? c.gender
              : null) as GenderCode,
            shirt_size: cfg.survey_shirt ? c.shirt_size?.trim() || null : null,
            note: c.note?.trim() || null,
          }))
          .filter((c) => c.full_name.length > 0)
      : [];

  // ตรวจ roommate_member_id ว่าอยู่ในสมาคมเดียวกันจริง
  let safeRoommateId: string | null = null;
  if (
    attending &&
    cfg.survey_hotel &&
    payload.hotelNeeded &&
    payload.roomType === 'PAIR_MEMBER' &&
    payload.roommateMemberId &&
    payload.roommateMemberId !== payload.memberId
  ) {
    const { data: rm } = await adminDb
      .from('members')
      .select('id')
      .eq('association_id', assoc.id)
      .eq('id', payload.roommateMemberId)
      .maybeSingle();
    if (rm) safeRoommateId = rm.id;
  }

  // คำนวณยอดค่าใช้จ่ายโดยประมาณบนเซิร์ฟเวอร์
  const memberFee = Number(eventRes.data.registration_fee ?? 0);
  const companionUnitFee = cfg.companion_fee > 0 ? cfg.companion_fee : memberFee;
  const estimatedFee =
    attending && cfg.collect_fee ? memberFee + cleanCompanions.length * companionUnitFee : 0;

  const { data: savedResp, error: upsertErr } = await adminDb
    .from('event_survey_responses')
    .upsert(
      {
        association_id: assoc.id,
        survey_id: survey.id,
        event_id: eventId,
        member_id: payload.memberId,
        attendance_status: payload.attendanceStatus,
        travel_mode: attending && cfg.survey_travel ? payload.travelMode : null,
        travel_pickup_point:
          attending && cfg.survey_travel && payload.travelMode === 'CLUB_BUS'
            ? payload.travelPickupPoint?.trim() || null
            : null,
        carpool_group_note:
          attending && cfg.survey_travel && payload.travelMode === 'CARPOOL'
            ? payload.carpoolGroupNote?.trim() || null
            : null,
        hotel_needed: attending && cfg.survey_hotel ? Boolean(payload.hotelNeeded) : false,
        room_type:
          attending && cfg.survey_hotel && payload.hotelNeeded
            ? payload.roomType ?? 'PAIR_MEMBER'
            : 'NO_ROOM',
        roommate_member_id: safeRoommateId,
        roommate_note:
          attending && cfg.survey_hotel && payload.hotelNeeded
            ? payload.roommateNote?.trim() || null
            : null,
        shirt_size: attending && cfg.survey_shirt ? payload.shirtSize?.trim() || null : null,
        estimated_fee: estimatedFee,
        member_note: payload.memberNote?.trim() || null,
        auth_method: authMethod,
        submitted_at: new Date().toISOString(),
      },
      { onConflict: 'survey_id,member_id' }
    )
    .select('id')
    .single();

  if (upsertErr || !savedResp) {
    return { ok: false, error: upsertErr?.message || 'บันทึกคำตอบแบบสำรวจไม่สำเร็จ' };
  }

  // ซิงก์ผู้ติดตาม (อ่านของเดิมไว้สำรอง -> ลบเฉพาะสมาคมนี้ -> เพิ่มชุดล่าสุด)
  const { data: prevCompanions, error: prevCompErr } = await adminDb
    .from('event_survey_companions')
    .select(
      'id, association_id, response_id, full_name, relationship, gender, shirt_size, note, created_at'
    )
    .eq('association_id', assoc.id)
    .eq('response_id', savedResp.id);

  if (prevCompErr) {
    return {
      ok: false,
      error: `ไม่สามารถตรวจสอบข้อมูลผู้ติดตามเดิมได้: ${prevCompErr.message}`,
    };
  }

  if (prevCompanions && prevCompanions.length > 0) {
    const { error: delCompErr } = await adminDb
      .from('event_survey_companions')
      .delete()
      .eq('association_id', assoc.id)
      .eq('response_id', savedResp.id);

    if (delCompErr) {
      return {
        ok: false,
        error: `ไม่สามารถอัปเดตข้อมูลผู้ติดตามเดิมได้: ${delCompErr.message}`,
      };
    }
  }

  if (cleanCompanions.length > 0) {
    const { error: compErr } = await adminDb
      .from('event_survey_companions')
      .insert(
        cleanCompanions.map((c) => ({
          association_id: assoc.id,
          response_id: savedResp.id,
          ...c,
        }))
      );

    if (compErr) {
      // พยายามกู้คืนรายชื่อเดิมหากบันทึกชุดใหม่ล้มเหลว
      if (prevCompanions && prevCompanions.length > 0) {
        const { error: restoreErr } = await adminDb
          .from('event_survey_companions')
          .insert(prevCompanions);

        if (restoreErr) {
          console.error('Failed to restore event_survey_companions:', restoreErr);
          return {
            ok: false,
            error: `บันทึกข้อมูลผู้ติดตามไม่สำเร็จ และไม่สามารถกู้คืนรายชื่อเดิมได้ กรุณาตรวจสอบและบันทึกใหม่อีกครั้ง: ${compErr.message}`,
          };
        }
      }

      return {
        ok: false,
        error: `บันทึกข้อมูลผู้ติดตามไม่สำเร็จ (กู้คืนข้อมูลเดิมให้แล้ว): ${compErr.message}`,
      };
    }
  }

  // บันทึกคำถามส่วนตัว 1-ต่อ-1 ถึงแอดมิน (ถ้ามี)
  const msgText = payload.newQuestionMessage?.trim();
  if (msgText) {
    await adminDb.from('event_survey_messages').insert({
      association_id: assoc.id,
      response_id: savedResp.id,
      sender_role: isAdmin ? 'ADMIN' : 'MEMBER',
      message_text: msgText,
      created_by: userId,
    });
  }

  revalidateSurveyPaths(slug, eventId);
  return { ok: true, estimatedFee };
}

/**
 * 3) บันทึกการตั้งค่าแบบสำรวจ (แอดมิน/กรรมการ) รองรับอัปโหลดแบนเนอร์และตั้ง PIN 4 หลัก
 */
export async function saveEventSurveySettingsAction(
  slug: string,
  eventId: string,
  formData: FormData
): Promise<{ ok: boolean; error?: string; bannerUrl?: string | null }> {
  const ctx = await requireAssociationTenant(slug);
  if (ctx.role === 'MEMBER') return { ok: false, error: 'ไม่มีสิทธิ์ตั้งค่าแบบสำรวจ' };

  const assocId = ctx.association.id;
  const { data: ev } = await ctx.db
    .from('association_events')
    .select('id')
    .eq('association_id', assocId)
    .eq('id', eventId)
    .maybeSingle();
  if (!ev) return { ok: false, error: 'ไม่พบกิจกรรมนี้ในสมาคมของคุณ' };

  const title = String(formData.get('title') || '').trim();
  if (!title) return { ok: false, error: 'กรุณาระบุหัวข้อแบบสำรวจ' };

  const description = String(formData.get('description') || '').trim() || null;
  const announcementText = String(formData.get('announcementText') || '').trim() || null;
  const contactLineUrl = String(formData.get('contactLineUrl') || '').trim() || null;
  const contactPhone = String(formData.get('contactPhone') || '').trim() || null;
  const accessModeRaw = String(formData.get('accessMode') || 'PIN_OR_EMAIL');
  const accessMode =
    accessModeRaw === 'PIN_ONLY' || accessModeRaw === 'EMAIL_ONLY'
      ? accessModeRaw
      : 'PIN_OR_EMAIL';
  const pinEnabled = formData.get('pinEnabled') === 'true';
  const allowUndecided = formData.get('allowUndecided') === 'true';
  const allowSelfEdit = formData.get('allowSelfEdit') === 'true';
  const showPublicSummary = formData.get('showPublicSummary') === 'true';
  const isOpen = formData.get('isOpen') === 'true';
  const deadlineRaw = String(formData.get('deadlineDate') || '').trim();
  const deadlineAt = /^\d{4}-\d{2}-\d{2}$/.test(deadlineRaw)
    ? `${deadlineRaw}T23:59:59+07:00`
    : null;

  const newPin = String(formData.get('newPin') || '').trim();
  if (newPin && !/^\d{4}$/.test(newPin)) {
    return { ok: false, error: 'รหัส PIN ต้องเป็นตัวเลข 4 หลักเท่านั้น (หรือเว้นว่างเพื่อใช้รหัสเดิม)' };
  }

  let parsedConfig = normalizeSurveyConfig({});
  try {
    parsedConfig = normalizeSurveyConfig(JSON.parse(String(formData.get('configJson') || '{}')));
  } catch {
    return { ok: false, error: 'รูปแบบการตั้งค่าหัวข้อสำรวจไม่ถูกต้อง' };
  }

  const { data: existingSurvey } = await ctx.db
    .from('event_surveys')
    .select('id, pin_code_hash, banner_url')
    .eq('association_id', assocId)
    .eq('event_id', eventId)
    .maybeSingle();

  let bannerUrl: string | null = String(formData.get('bannerUrl') || '').trim() || null;
  const bannerFile = formData.get('bannerFile');
  if (bannerFile instanceof File && bannerFile.size > 0) {
    if (bannerFile.size > 2 * 1024 * 1024) {
      return { ok: false, error: 'ขนาดภาพแบนเนอร์ต้องไม่เกิน 2 MB' };
    }
    const buf = Buffer.from(await bannerFile.arrayBuffer());
    const ext = detectImageExtension(buf, bannerFile.type);
    if (!ext) {
      return { ok: false, error: 'รองรับเฉพาะไฟล์รูปแบนเนอร์ JPG, PNG หรือ WebP' };
    }
    const storageAdmin = createStorageAdminClient();
    const filePath = `${assocId}/${eventId}/banner-${crypto.randomBytes(4).toString('hex')}.${ext}`;
    const { error: upErr } = await storageAdmin.storage
      .from(BANNER_BUCKET)
      .upload(filePath, buf, {
        contentType: ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg',
        upsert: false,
      });
    if (upErr) {
      return {
        ok: false,
        error: `อัปโหลดแบนเนอร์ไม่สำเร็จ (ตรวจว่าสร้าง public bucket "${BANNER_BUCKET}" แล้วหรือยัง): ${upErr.message}`,
      };
    }
    const { data: pub } = storageAdmin.storage.from(BANNER_BUCKET).getPublicUrl(filePath);
    bannerUrl = pub.publicUrl;
  } else if (!bannerUrl && existingSurvey?.banner_url && formData.get('clearBanner') !== 'true') {
    bannerUrl = existingSurvey.banner_url;
  }

  const pinCodeHash = newPin ? hashSurveyPin(newPin) : existingSurvey?.pin_code_hash ?? null;
  if (pinEnabled && accessMode !== 'EMAIL_ONLY' && !pinCodeHash) {
    return { ok: false, error: 'กรุณากำหนดรหัส PIN 4 หลักก่อนเปิดใช้งานโหมด PIN' };
  }

  const supabaseUser = await createClient();
  const { data: authRes } = await supabaseUser.auth.getUser();

  const { error: saveErr } = await ctx.db.from('event_surveys').upsert(
    {
      association_id: assocId,
      event_id: eventId,
      title,
      description,
      announcement_text: announcementText,
      banner_url: bannerUrl,
      contact_line_url: contactLineUrl,
      contact_phone: contactPhone,
      access_mode: accessMode,
      pin_code_hash: pinCodeHash,
      pin_enabled: pinEnabled,
      allow_undecided: allowUndecided,
      allow_self_edit: allowSelfEdit,
      show_public_summary: showPublicSummary,
      deadline_at: deadlineAt,
      is_open: isOpen,
      config: parsedConfig,
      created_by: authRes.user?.id ?? null,
    },
    { onConflict: 'event_id' }
  );

  if (saveErr) return { ok: false, error: saveErr.message };
  revalidateSurveyPaths(ctx.association.slug, eventId);
  return { ok: true, bannerUrl };
}

/**
 * 4) แอดมินตอบกลับข้อความสอบถามส่วนตัวของสมาชิก (Q&A 1-ต่อ-1)
 */
export async function replySurveyMessageAction(
  slug: string,
  eventId: string,
  responseId: string,
  messageText: string
): Promise<{ ok: boolean; error?: string }> {
  const ctx = await requireAssociationTenant(slug);
  if (ctx.role === 'MEMBER') return { ok: false, error: 'ไม่มีสิทธิ์ตอบข้อความ' };
  const clean = messageText.trim();
  if (!clean) return { ok: false, error: 'กรุณาพิมพ์ข้อความตอบกลับ' };

  const supabaseUser = await createClient();
  const { data: authRes } = await supabaseUser.auth.getUser();

  const { error } = await ctx.db.from('event_survey_messages').insert({
    association_id: ctx.association.id,
    response_id: responseId,
    sender_role: 'ADMIN',
    message_text: clean,
    created_by: authRes.user?.id ?? null,
  });

  if (error) return { ok: false, error: error.message };
  revalidateSurveyPaths(ctx.association.slug, eventId);
  return { ok: true };
}