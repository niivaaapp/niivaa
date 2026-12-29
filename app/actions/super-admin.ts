// app/actions/super-admin.ts
'use server';

// 🌟 นำเข้า Supabase JS แบบดั้งเดิม สำหรับใช้สิทธิ์ Service Role (ทะลุ RLS)
import { createClient } from '@supabase/supabase-js';

// 🌟 สร้าง Admin Client ด้วย Service Role Key (ห้ามใช้ NEXT_PUBLIC_ นำหน้าเด็ดขาด)
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY! // ต้องมีตัวแปรนี้ในไฟล์ .env.local
);

// 1. ฟังก์ชันดึงข้อมูลผู้ใช้ทั้งหมด
// 1. ฟังก์ชันดึงข้อมูลผู้ใช้ทั้งหมด
export async function getAdminUsers() {
  try {
    // 1. ดึงข้อมูล profiles, organization_members, subscriptions, plans และ auth.users พร้อมกัน
    const [profilesRes, membersRes, subsRes, plansRes, authUsersRes] = await Promise.all([
      supabaseAdmin
        .from('profiles')
        .select('*')
        .order('created_at', { ascending: false }),
      supabaseAdmin
        .from('organization_members')
        .select('org_id, profile_id'),
      supabaseAdmin
        .from('subscriptions')
        .select('id, org_id, plan_id, status, start_date, valid_until, cancel_at_period_end')
        .order('valid_until', { ascending: false }),
      supabaseAdmin
        .from('plans')
        .select('*'),
      supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
    ]);

    if (profilesRes.error) throw profilesRes.error;

    const profiles = profilesRes.data || [];
    const members = membersRes.data || [];
    const subs = subsRes.data || [];
    const plans = plansRes.data || [];
    const authUsers = authUsersRes.data?.users || [];

    // สร้าง Map ของ auth.users ด้วย id เพื่อดึง email และชื่อจาก metadata
    const authUserMap = new Map<string, any>();
    authUsers.forEach((au) => {
      authUserMap.set(au.id, au);
    });

    // สร้าง Map ชื่อแพ็กเกจจาก plans
    const planMap = new Map<string, string>();
    plans.forEach((p: any) => {
      planMap.set(p.id, p.name || p.plan_name || p.code || 'แพ็กเกจสมาชิก');
    });

    // จัดกลุ่ม subscriptions ตาม org_id
    const subsByOrg = new Map<string, any[]>();
    subs.forEach((s: any) => {
      const list = subsByOrg.get(s.org_id) || [];
      list.push({
        ...s,
        plan_name: planMap.get(s.plan_id) || 'ไม่ระบุแพ็กเกจ',
      });
      subsByOrg.set(s.org_id, list);
    });

    // จัดกลุ่ม org_id ทั้งหมดที่ profile แต่ละคนสังกัดอยู่
    const orgsByProfile = new Map<string, string[]>();
    members.forEach((m: any) => {
      const uid = m.profile_id || m.user_id;
      if (!uid || !m.org_id) return;
      const list = orgsByProfile.get(uid) || [];
      list.push(m.org_id);
      orgsByProfile.set(uid, list);
    });

    // รวมข้อมูลชื่อจริง อีเมล และวันครบกำหนดเข้ากับรายชื่อผู้ใช้แต่ละคน
    const enrichedUsers = profiles.map((user: any) => {
      const authUser = authUserMap.get(user.id);
      const orgIds = orgsByProfile.get(user.id) || [];
      const userSubs = orgIds.flatMap((orgId) => subsByOrg.get(orgId) || []);

      userSubs.sort((a, b) => {
        if (a.status === 'active' && b.status !== 'active') return -1;
        if (b.status === 'active' && a.status !== 'active') return 1;
        return new Date(b.valid_until).getTime() - new Date(a.valid_until).getTime();
      });

      const latestSub = userSubs[0] || null;

      // ไล่หาชื่อจากทุกคอลัมน์ใน profiles และสำรองจาก auth.users (เช่น ตอนสมัครด้วย Google)
      const combinedFirstLast = [user.first_name, user.last_name]
        .filter(Boolean)
        .join(' ')
        .trim();

      const displayName =
        user.full_name?.trim() ||
        user.display_name?.trim() ||
        user.name?.trim() ||
        combinedFirstLast ||
        authUser?.user_metadata?.full_name?.trim() ||
        authUser?.user_metadata?.name?.trim() ||
        null;

      const resolvedEmail = user.email || authUser?.email || null;

      return {
        ...user,
        display_name: displayName,
        email: resolvedEmail,
        valid_until: latestSub?.valid_until || null,
        subscription_status: latestSub?.status || null,
        plan_name: latestSub?.plan_name || null,
        cancel_at_period_end: latestSub?.cancel_at_period_end || false,
        subscriptions_count: userSubs.length,
      };
    });

    return { success: true, data: enrichedUsers };
  } catch (err: any) {
    return { success: false, message: err.message };
  }
}

// 2. ฟังก์ชันดึงข้อมูล Workspaces ทั้งหมด
export async function getAdminWorkspaces() {
  try {
    const { data, error } = await supabaseAdmin
      .from('workspaces')
      // 🌟 เปลี่ยนเป็น profiles(*) เพื่อดึงมาทั้งหมด ป้องกันปัญหาชื่อคอลัมน์ผิด
      .select('*, profiles(*)') 
      .order('created_at', { ascending: false });

    if (error) {
      console.error("❌ DB Error ใน getAdminWorkspaces:", error);
      throw error;
    }
    return { success: true, data };
  } catch (error: any) {
    return { success: false, message: error.message, data: null };
  }
}

// ... (โค้ด deleteUserAccount และ deleteWorkspace เดิมของคุณให้อยู่ต่อจากนี้ครับ) ...

// ฟังก์ชันลบผู้ใช้แบบถอนรากถอนโคน (ถ้าทำ ON DELETE CASCADE ไว้ ข้อมูลที่ผูกกันจะหายหมด)
export async function deleteUserAccount(userId: string) {
  try {
    const { error } = await supabaseAdmin.auth.admin.deleteUser(userId);
    if (error) throw new Error(error.message);
    return { success: true, message: 'ลบบัญชีผู้ใช้สำเร็จ' };
  } catch (error: any) {
    console.error("Delete user error:", error);
    return { success: false, message: error.message };
  }
}

// ฟังก์ชันลบเฉพาะ Workspace (กรณีแอดมินต้องการเคลียร์โปรเจกต์ขยะ)
export async function deleteWorkspace(workspaceId: string) {
  try {
    const { error } = await supabaseAdmin
      .from('workspaces')
      .delete()
      .eq('id', workspaceId);

    if (error) throw new Error(error.message);
    return { success: true, message: 'ลบ Workspace สำเร็จ' };
  } catch (error: any) {
    console.error("Delete workspace error:", error);
    return { success: false, message: error.message };
  }
}