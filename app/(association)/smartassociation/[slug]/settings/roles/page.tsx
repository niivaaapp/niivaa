// app/(association)/smartassociation/[slug]/settings/roles/page.tsx
import Link from 'next/link';
import { ArrowLeft, Shield } from 'lucide-react';
import { StaffRolesManager } from '@/components/association/StaffRolesManager';
import {
  createAssocAdminClient,
  createStorageAdminClient,
} from '@/lib/association/supabase-admin';
import {
  ROLE_META,
  STAFF_VIEW_ROLES,
  compareMemberNo,
  isAssocStaffRole,
  type AssocStaffRole,
  type LinkableMemberOption,
  type StaffListItem,
} from '@/lib/association/staff-types';
import { requireAssociationTenant } from '@/lib/association/tenant';

export const dynamic = 'force-dynamic';

interface MembershipRow {
  user_id: string;
  role: string;
  is_active: boolean;
}

interface MemberRow {
  id: string;
  member_no: string | null;
  prefix: string | null;
  first_name: string;
  last_name: string;
  email: string | null;
  status: string;
  user_id: string | null;
}

function buildMemberFullName(m: MemberRow): string {
  return [m.prefix, m.first_name, m.last_name]
    .map((s) => (s ?? '').trim())
    .filter(Boolean)
    .join(' ');
}

function ErrorBox({ message }: { message: string }) {
  return (
    <main className="min-h-screen bg-[#0a1128] px-4 py-12 text-white">
      <div className="mx-auto max-w-lg rounded-2xl border border-amber-400/60 bg-[#002B49] p-6">
        <h1 className="text-lg font-bold text-amber-200">
          ไม่สามารถโหลดหน้าจัดการสิทธิ์กรรมการได้
        </h1>
        <p className="mt-2 text-sm text-slate-200">{message}</p>
      </div>
    </main>
  );
}

export default async function AssociationStaffRolesPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const ctx = await requireAssociationTenant(slug);
  const roleStr = String(ctx.role);
  const canView = STAFF_VIEW_ROLES.includes(roleStr as AssocStaffRole);
  const canManage = roleStr === 'ADMIN';

  if (!canView) {
    return (
      <main
        style={ctx.cssVars}
        className="min-h-screen bg-[var(--assoc-bg)] px-4 py-12 text-[var(--assoc-text,#FFFFFF)]"
      >
        <div className="mx-auto max-w-lg space-y-4 rounded-2xl border border-amber-400/60 bg-[#002B49] p-6 text-white">
          <div className="flex items-center gap-2.5 text-amber-200">
            <Shield className="h-6 w-6 shrink-0" />
            <h1 className="text-lg font-bold">ไม่มีสิทธิ์เปิดดูรายการกรรมการทั้งหมด</h1>
          </div>
          <p className="text-sm text-slate-200">
            ตามนโยบายความปลอดภัยฐานข้อมูล บัญชีที่มีบทบาท <strong>{roleStr}</strong>{' '}
            สามารถใช้งานเมนูหลักตามหน้าที่ได้ แต่การเปิดดูและจัดการรายชื่อสิทธิ์กรรมการสงวนไว้สำหรับ{' '}
            <strong>ADMIN</strong> (ดูอย่างเดียว: PRESIDENT, SECRETARY, REGISTRAR, AUDITOR)
          </p>
          <Link
            href={`/smartassociation/${encodeURIComponent(ctx.association.slug)}/dashboard`}
            className="inline-flex items-center gap-2 rounded-xl bg-[#facc15] px-4 py-2 text-sm font-bold text-[#0a1128] hover:bg-amber-300"
          >
            <ArrowLeft className="h-4 w-4" />
            กลับไปหน้าแดชบอร์ด
          </Link>
        </div>
      </main>
    );
  }

  const adminDb = createAssocAdminClient();
  const assocId = ctx.association.id;

  const [memRes, membersRes] = await Promise.all([
    adminDb
      .from('association_memberships')
      .select('user_id, role, is_active')
      .eq('association_id', assocId),
    adminDb
      .from('members')
      .select('id, member_no, prefix, first_name, last_name, email, status, user_id')
      .eq('association_id', assocId),
  ]);

  if (memRes.error) return <ErrorBox message={memRes.error.message} />;
  if (membersRes.error) return <ErrorBox message={membersRes.error.message} />;

  const memberships = (memRes.data ?? []) as MembershipRow[];
  const memberRows = (membersRes.data ?? []) as MemberRow[];

  // แผนที่ user_id -> แถวทะเบียนสมาชิก
  const memberByUserId = new Map<string, MemberRow>();
  for (const m of memberRows) {
    if (m.user_id) memberByUserId.set(m.user_id, m);
  }

  // ดึงอีเมลและชื่อจาก auth.users เป็นชุดละ 10 เพื่อไม่ให้ชน rate limit
  const authAdmin = createStorageAdminClient();
  const userInfoMap = new Map<
    string,
    { email: string; displayName: string; lastSignInAt: string | null }
  >();

  for (let i = 0; i < memberships.length; i += 10) {
    const batch = memberships.slice(i, i + 10);
    const settled = await Promise.all(
      batch.map(async (row) => {
        const { data, error } = await authAdmin.auth.admin.getUserById(row.user_id);
        if (error || !data.user) {
          return {
            id: row.user_id,
            email: '(ไม่พบอีเมลในระบบ Auth)',
            displayName: 'บัญชีไม่ทราบชื่อ',
            lastSignInAt: null as string | null,
          };
        }
        const meta = data.user.user_metadata as Record<string, unknown> | undefined;
        const metaName =
          (typeof meta?.full_name === 'string' && meta.full_name.trim()) ||
          (typeof meta?.name === 'string' && meta.name.trim()) ||
          '';
        const email = data.user.email ?? '(ไม่มีอีเมล)';
        return {
          id: row.user_id,
          email,
          displayName: metaName || email.split('@')[0] || 'ผู้ใช้งาน',
          lastSignInAt: data.user.last_sign_in_at ?? null,
        };
      })
    );
    for (const info of settled) {
      userInfoMap.set(info.id, {
        email: info.email,
        displayName: info.displayName,
        lastSignInAt: info.lastSignInAt,
      });
    }
  }

  const initialStaff: StaffListItem[] = memberships
    .map((row) => {
      const safeRole: AssocStaffRole = isAssocStaffRole(row.role)
        ? row.role
        : 'MEMBER';
      const userInfo = userInfoMap.get(row.user_id);
      const linked = memberByUserId.get(row.user_id) ?? null;
      return {
        userId: row.user_id,
        email: userInfo?.email ?? '-',
        displayName: userInfo?.displayName ?? 'ผู้ใช้งาน',
        role: safeRole,
        isActive: Boolean(row.is_active),
        lastSignInAt: userInfo?.lastSignInAt ?? null,
        linkedMemberId: linked?.id ?? null,
        linkedMemberNo: linked?.member_no ?? null,
        linkedMemberName: linked ? buildMemberFullName(linked) : null,
        linkedMemberStatus: linked?.status ?? null,
      };
    })
    .sort((a, b) => {
      if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
      const orderCmp =
        ROLE_META[a.role].sortOrder - ROLE_META[b.role].sortOrder;
      if (orderCmp !== 0) return orderCmp;
      return a.email.localeCompare(b.email, 'en');
    });

  const linkableMembers: LinkableMemberOption[] = memberRows
    .map((m) => ({
      id: m.id,
      memberNo: m.member_no,
      fullName: buildMemberFullName(m),
      email: m.email,
      status: m.status,
      userId: m.user_id,
    }))
    .sort((a, b) => {
      const noCmp = compareMemberNo(a.memberNo, b.memberNo);
      if (noCmp !== 0) return noCmp;
      return a.fullName.localeCompare(b.fullName, 'th');
    });

  return (
    <main
      style={ctx.cssVars}
      className="min-h-screen bg-[var(--assoc-bg)] text-[var(--assoc-text,#FFFFFF)]"
    >
      <div className="mx-auto max-w-6xl px-4 py-6">
        <StaffRolesManager
          slug={ctx.association.slug}
          associationName={ctx.association.name_th}
          currentUserId={ctx.user.id}
          currentRole={roleStr}
          canManage={canManage}
          initialStaff={initialStaff}
          linkableMembers={linkableMembers}
        />
      </div>
    </main>
  );
}