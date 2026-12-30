// lib/association/staff-actions.ts
'use server';

import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import type { User } from '@supabase/supabase-js';
import {
  createAssocAdminClient,
  createStorageAdminClient,
} from './supabase-admin';
import { requireAssociationTenant } from './tenant';
import {
  isAssocStaffRole,
  type StaffActionResult,
} from './staff-types';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function revalidateAssocStaffPaths(slug: string) {
  revalidatePath(`/smartassociation/${slug}/settings/roles`);
  revalidatePath(`/smartassociation/${slug}/dashboard`);
  revalidatePath(`/smartassociation/${slug}/members`);
}

async function resolveInviteRedirectUrl(): Promise<string> {
  try {
    const h = await headers();
    const host = h.get('x-forwarded-host') ?? h.get('host');
    const proto = h.get('x-forwarded-proto') ?? 'https';
    if (host) {
      return `${proto}://${host}/login?app=association`;
    }
  } catch {
    // ใช้ค่าเริ่มต้นด้านล่างหากอ่าน headers ไม่ได้
  }
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://niivaa.com').replace(
    /\/+$/,
    ''
  );
  return `${siteUrl}/login?app=association`;
}

async function findAuthUserByEmail(
  email: string
): Promise<{ user: User | null; error: string | null }> {
  const target = email.trim().toLowerCase();
  const authAdmin = createStorageAdminClient();
  const perPage = 1000;

  for (let page = 1; page <= 10; page += 1) {
    const { data, error } = await authAdmin.auth.admin.listUsers({
      page,
      perPage,
    });
    if (error) return { user: null, error: error.message };
    const users = data?.users ?? [];
    const hit = users.find(
      (u) => (u.email ?? '').trim().toLowerCase() === target
    );
    if (hit) return { user: hit, error: null };
    if (users.length < perPage) break;
  }
  return { user: null, error: null };
}

async function countActiveAdmins(
  adminDb: ReturnType<typeof createAssocAdminClient>,
  associationId: string
): Promise<{ count: number; error: string | null }> {
  const { count, error } = await adminDb
    .from('association_memberships')
    .select('user_id', { count: 'exact', head: true })
    .eq('association_id', associationId)
    .eq('role', 'ADMIN')
    .eq('is_active', true);

  if (error) return { count: 0, error: error.message };
  return { count: count ?? 0, error: null };
}

async function safelyLinkMemberRecord(
  adminDb: ReturnType<typeof createAssocAdminClient>,
  associationId: string,
  targetUserId: string,
  memberId: string | null
): Promise<{ ok: boolean; error?: string }> {
  const { data: currentLinked, error: curErr } = await adminDb
    .from('members')
    .select('id')
    .eq('association_id', associationId)
    .eq('user_id', targetUserId)
    .maybeSingle();

  if (curErr) return { ok: false, error: curErr.message };

  if (!memberId) {
    if (!currentLinked) return { ok: true };
    const { error: unlinkErr } = await adminDb
      .from('members')
      .update({ user_id: null })
      .eq('association_id', associationId)
      .eq('id', currentLinked.id);
    if (unlinkErr) return { ok: false, error: unlinkErr.message };
    return { ok: true };
  }

  if (!UUID_RE.test(memberId)) {
    return { ok: false, error: 'รหัสทะเบียนสมาชิกไม่ถูกต้อง' };
  }

  if (currentLinked?.id === memberId) {
    return { ok: true };
  }

  const { data: targetMember, error: tmErr } = await adminDb
    .from('members')
    .select('id, user_id')
    .eq('association_id', associationId)
    .eq('id', memberId)
    .maybeSingle();

  if (tmErr) return { ok: false, error: tmErr.message };
  if (!targetMember) {
    return { ok: false, error: 'ไม่พบทะเบียนสมาชิกนี้ในสมาคมปัจจุบัน' };
  }
  if (targetMember.user_id && targetMember.user_id !== targetUserId) {
    return {
      ok: false,
      error: 'ทะเบียนสมาชิกนี้ถูกผูกไว้กับบัญชีผู้ใช้อื่นแล้ว กรุณายกเลิกการผูกเดิมก่อน',
    };
  }

  if (currentLinked) {
    const { error: unlinkOldErr } = await adminDb
      .from('members')
      .update({ user_id: null })
      .eq('association_id', associationId)
      .eq('id', currentLinked.id);
    if (unlinkOldErr) return { ok: false, error: unlinkOldErr.message };
  }

  const { error: linkErr } = await adminDb
    .from('members')
    .update({ user_id: targetUserId })
    .eq('association_id', associationId)
    .eq('id', memberId);

  if (linkErr) {
    // คืนค่าเดิมให้แถวเก่าหากผูกแถวใหม่ไม่สำเร็จ
    if (currentLinked) {
      await adminDb
        .from('members')
        .update({ user_id: targetUserId })
        .eq('association_id', associationId)
        .eq('id', currentLinked.id);
    }
    return { ok: false, error: linkErr.message };
  }

  return { ok: true };
}

export async function addOrInviteStaffAction(input: {
  slug: string;
  email: string;
  role: string;
  sendInviteIfMissing?: boolean;
  memberId?: string | null;
}): Promise<StaffActionResult> {
  // เรียกนอก try/catch เพื่อไม่กลืน NEXT_REDIRECT
  const ctx = await requireAssociationTenant(input.slug);
  if (String(ctx.role) !== 'ADMIN') {
    return {
      ok: false,
      error: 'เฉพาะผู้ดูแลระบบ (ADMIN) ของสมาคมเท่านั้นที่เพิ่มหรือแก้ไขสิทธิ์กรรมการได้',
    };
  }

  const email = input.email.trim().toLowerCase();
  if (!EMAIL_RE.test(email)) {
    return { ok: false, error: 'รูปแบบอีเมลไม่ถูกต้อง' };
  }

  if (!isAssocStaffRole(input.role)) {
    return { ok: false, error: 'บทบาท (role) ที่เลือกไม่ถูกต้อง' };
  }

  const cleanMemberId = input.memberId?.trim() || null;
  if (cleanMemberId && !UUID_RE.test(cleanMemberId)) {
    return { ok: false, error: 'รหัสทะเบียนสมาชิกไม่ถูกต้อง' };
  }

  try {
    const adminDb = createAssocAdminClient();
    const assocId = ctx.association.id;

    const lookup = await findAuthUserByEmail(email);
    if (lookup.error) {
      return { ok: false, error: `ค้นหาบัญชีผู้ใช้ไม่สำเร็จ: ${lookup.error}` };
    }

    let targetUser = lookup.user;
    let invitedNow = false;

    if (!targetUser) {
      if (!input.sendInviteIfMissing) {
        return {
          ok: false,
          error: `ไม่พบบัญชีที่ใช้อีเมล ${email} ในระบบ NiiVaa กรุณาให้กรรมการเข้าสู่ระบบครั้งแรกที่ niivaa.com/login?app=association หรือติ๊ก "ส่งอีเมลเชิญสร้างบัญชีอัตโนมัติ"`,
        };
      }

      const authAdmin = createStorageAdminClient();
      const redirectTo = await resolveInviteRedirectUrl();
      const { data: inviteData, error: inviteErr } =
        await authAdmin.auth.admin.inviteUserByEmail(email, { redirectTo });

      if (inviteErr || !inviteData.user) {
        return {
          ok: false,
          error: `ส่งอีเมลเชิญไม่สำเร็จ (${inviteErr?.message ?? 'ไม่ทราบสาเหตุ'}) แนะนำให้กรรมการสมัคร/เข้าสู่ระบบด้วยตัวเองที่ niivaa.com/login?app=association ก่อนแล้วค่อยเพิ่มอีเมลอีกครั้ง`,
        };
      }
      targetUser = inviteData.user;
      invitedNow = true;
    }

    if (cleanMemberId) {
      const { data: memberRow, error: mErr } = await adminDb
        .from('members')
        .select('id, user_id')
        .eq('association_id', assocId)
        .eq('id', cleanMemberId)
        .maybeSingle();

      if (mErr) return { ok: false, error: `ตรวจทะเบียนสมาชิกไม่สำเร็จ: ${mErr.message}` };
      if (!memberRow) {
        return { ok: false, error: 'ไม่พบทะเบียนสมาชิกที่เลือกในสมาคมนี้' };
      }
      if (memberRow.user_id && memberRow.user_id !== targetUser.id) {
        return {
          ok: false,
          error: 'ทะเบียนสมาชิกที่เลือกถูกผูกไว้กับบัญชีผู้ใช้อื่นแล้ว',
        };
      }
    }

    const { data: existing, error: exErr } = await adminDb
      .from('association_memberships')
      .select('role, is_active')
      .eq('association_id', assocId)
      .eq('user_id', targetUser.id)
      .maybeSingle();

    if (exErr) return { ok: false, error: `ตรวจสิทธิ์เดิมไม่สำเร็จ: ${exErr.message}` };

    if (existing) {
      if (targetUser.id === ctx.user.id && input.role !== 'ADMIN') {
        return {
          ok: false,
          error: 'ไม่สามารถลดสิทธิ์บัญชีผู้ดูแลระบบของตัวเองได้ ให้ ADMIN ท่านอื่นดำเนินการแทน',
        };
      }

      if (existing.role === 'ADMIN' && existing.is_active && input.role !== 'ADMIN') {
        const cnt = await countActiveAdmins(adminDb, assocId);
        if (cnt.error) return { ok: false, error: cnt.error };
        if (cnt.count <= 1) {
          return {
            ok: false,
            error: 'ไม่สามารถลดสิทธิ์ ADMIN คนสุดท้ายที่ยังเปิดใช้งานได้',
          };
        }
      }

      const { error: updErr } = await adminDb
        .from('association_memberships')
        .update({ role: input.role, is_active: true })
        .eq('association_id', assocId)
        .eq('user_id', targetUser.id);

      if (updErr) return { ok: false, error: `อัปเดตสิทธิ์ไม่สำเร็จ: ${updErr.message}` };
    } else {
      const { error: insErr } = await adminDb
        .from('association_memberships')
        .insert({
          association_id: assocId,
          user_id: targetUser.id,
          role: input.role,
          is_active: true,
        });

      if (insErr) return { ok: false, error: `เพิ่มสิทธิ์ไม่สำเร็จ: ${insErr.message}` };
    }

    let warning: string | undefined;
    if (cleanMemberId) {
      const linkRes = await safelyLinkMemberRecord(
        adminDb,
        assocId,
        targetUser.id,
        cleanMemberId
      );
      if (!linkRes.ok) {
        warning = `บันทึกสิทธิ์แล้ว แต่ผูกทะเบียนสมาชิกไม่สำเร็จ: ${linkRes.error}`;
      }
    }

    revalidateAssocStaffPaths(ctx.association.slug);

    const actionWord = existing ? 'อัปเดตสิทธิ์' : 'เพิ่มสิทธิ์';
    const inviteNote = invitedNow
      ? ' และส่งอีเมลเชิญให้กรรมการตั้งรหัสผ่าน/ยืนยันบัญชีแล้ว'
      : '';

    return {
      ok: true,
      message: `${actionWord} ${email} เป็น ${input.role} เรียบร้อยแล้ว${inviteNote}`,
      warning,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการบันทึกสิทธิ์',
    };
  }
}

export async function updateStaffRoleAction(input: {
  slug: string;
  targetUserId: string;
  role: string;
}): Promise<StaffActionResult> {
  const ctx = await requireAssociationTenant(input.slug);
  if (String(ctx.role) !== 'ADMIN') {
    return {
      ok: false,
      error: 'เฉพาะผู้ดูแลระบบ (ADMIN) เท่านั้นที่เปลี่ยนบทบาทได้',
    };
  }
  if (!UUID_RE.test(input.targetUserId)) {
    return { ok: false, error: 'รหัสผู้ใช้ไม่ถูกต้อง' };
  }
  if (!isAssocStaffRole(input.role)) {
    return { ok: false, error: 'บทบาท (role) ที่เลือกไม่ถูกต้อง' };
  }
  if (input.targetUserId === ctx.user.id && input.role !== 'ADMIN') {
    return {
      ok: false,
      error: 'ไม่สามารถลดสิทธิ์บัญชีตัวเองได้ กรุณาให้ ADMIN ท่านอื่นดำเนินการแทน',
    };
  }

  try {
    const adminDb = createAssocAdminClient();
    const assocId = ctx.association.id;

    const { data: existing, error: exErr } = await adminDb
      .from('association_memberships')
      .select('role, is_active')
      .eq('association_id', assocId)
      .eq('user_id', input.targetUserId)
      .maybeSingle();

    if (exErr) return { ok: false, error: exErr.message };
    if (!existing) return { ok: false, error: 'ไม่พบรายการสิทธิ์นี้ในสมาคม' };

    if (existing.role === 'ADMIN' && existing.is_active && input.role !== 'ADMIN') {
      const cnt = await countActiveAdmins(adminDb, assocId);
      if (cnt.error) return { ok: false, error: cnt.error };
      if (cnt.count <= 1) {
        return {
          ok: false,
          error: 'ไม่สามารถลดสิทธิ์ ADMIN คนสุดท้ายของสมาคมได้',
        };
      }
    }

    const { error: updErr } = await adminDb
      .from('association_memberships')
      .update({ role: input.role })
      .eq('association_id', assocId)
      .eq('user_id', input.targetUserId);

    if (updErr) return { ok: false, error: `เปลี่ยนบทบาทไม่สำเร็จ: ${updErr.message}` };

    revalidateAssocStaffPaths(ctx.association.slug);
    return { ok: true, message: `เปลี่ยนบทบาทเป็น ${input.role} เรียบร้อยแล้ว` };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการเปลี่ยนบทบาท',
    };
  }
}

export async function setStaffActiveAction(input: {
  slug: string;
  targetUserId: string;
  isActive: boolean;
}): Promise<StaffActionResult> {
  const ctx = await requireAssociationTenant(input.slug);
  if (String(ctx.role) !== 'ADMIN') {
    return {
      ok: false,
      error: 'เฉพาะผู้ดูแลระบบ (ADMIN) เท่านั้นที่เปิดหรือระงับสิทธิ์ได้',
    };
  }
  if (!UUID_RE.test(input.targetUserId)) {
    return { ok: false, error: 'รหัสผู้ใช้ไม่ถูกต้อง' };
  }
  if (input.targetUserId === ctx.user.id && !input.isActive) {
    return {
      ok: false,
      error: 'ไม่สามารถระงับสิทธิ์บัญชีตัวเองได้ กรุณาให้ ADMIN ท่านอื่นดำเนินการแทน',
    };
  }

  try {
    const adminDb = createAssocAdminClient();
    const assocId = ctx.association.id;

    const { data: existing, error: exErr } = await adminDb
      .from('association_memberships')
      .select('role, is_active')
      .eq('association_id', assocId)
      .eq('user_id', input.targetUserId)
      .maybeSingle();

    if (exErr) return { ok: false, error: exErr.message };
    if (!existing) return { ok: false, error: 'ไม่พบรายการสิทธิ์นี้ในสมาคม' };

    if (!input.isActive && existing.role === 'ADMIN' && existing.is_active) {
      const cnt = await countActiveAdmins(adminDb, assocId);
      if (cnt.error) return { ok: false, error: cnt.error };
      if (cnt.count <= 1) {
        return {
          ok: false,
          error: 'ไม่สามารถระงับสิทธิ์ ADMIN คนสุดท้ายของสมาคมได้',
        };
      }
    }

    const { error: updErr } = await adminDb
      .from('association_memberships')
      .update({ is_active: input.isActive })
      .eq('association_id', assocId)
      .eq('user_id', input.targetUserId);

    if (updErr) {
      return {
        ok: false,
        error: `ปรับสถานะสิทธิ์ไม่สำเร็จ: ${updErr.message}`,
      };
    }

    revalidateAssocStaffPaths(ctx.association.slug);
    return {
      ok: true,
      message: input.isActive
        ? 'เปิดใช้งานสิทธิ์เรียบร้อยแล้ว'
        : 'ระงับสิทธิ์ชั่วคราวเรียบร้อยแล้ว (ประวัติการทำงานเดิมยังอยู่ครบ)',
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการปรับสถานะสิทธิ์',
    };
  }
}

export async function linkStaffMemberAction(input: {
  slug: string;
  targetUserId: string;
  memberId: string | null;
}): Promise<StaffActionResult> {
  const ctx = await requireAssociationTenant(input.slug);
  if (String(ctx.role) !== 'ADMIN') {
    return {
      ok: false,
      error: 'เฉพาะผู้ดูแลระบบ (ADMIN) เท่านั้นที่ผูกทะเบียนสมาชิกได้',
    };
  }
  if (!UUID_RE.test(input.targetUserId)) {
    return { ok: false, error: 'รหัสผู้ใช้ไม่ถูกต้อง' };
  }

  try {
    const adminDb = createAssocAdminClient();
    const assocId = ctx.association.id;

    const { data: membership, error: memErr } = await adminDb
      .from('association_memberships')
      .select('user_id')
      .eq('association_id', assocId)
      .eq('user_id', input.targetUserId)
      .maybeSingle();

    if (memErr) return { ok: false, error: memErr.message };
    if (!membership) {
      return { ok: false, error: 'ไม่พบบัญชีนี้ในรายการสิทธิ์ของสมาคม' };
    }

    const cleanMemberId = input.memberId?.trim() || null;
    const res = await safelyLinkMemberRecord(
      adminDb,
      assocId,
      input.targetUserId,
      cleanMemberId
    );
    if (!res.ok) {
      return { ok: false, error: `ผูกทะเบียนสมาชิกไม่สำเร็จ: ${res.error}` };
    }

    revalidateAssocStaffPaths(ctx.association.slug);
    return {
      ok: true,
      message: cleanMemberId
        ? 'ผูกบัญชีเข้ากับทะเบียนสมาชิกเรียบร้อยแล้ว'
        : 'ยกเลิกการผูกทะเบียนสมาชิกเรียบร้อยแล้ว',
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการผูกทะเบียนสมาชิก',
    };
  }
}