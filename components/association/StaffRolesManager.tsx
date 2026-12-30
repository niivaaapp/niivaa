// components/association/StaffRolesManager.tsx
'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  Info,
  Link2,
  Mail,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Unlink,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  addOrInviteStaffAction,
  linkStaffMemberAction,
  setStaffActiveAction,
  updateStaffRoleAction,
} from '@/lib/association/staff-actions';
import {
  ASSOC_ROLE_VALUES,
  ROLE_META,
  type AssocStaffRole,
  type LinkableMemberOption,
  type StaffListItem,
} from '@/lib/association/staff-types';

interface Props {
  slug: string;
  associationName: string;
  currentUserId: string;
  currentRole: string;
  canManage: boolean;
  initialStaff: StaffListItem[];
  linkableMembers: LinkableMemberOption[];
}

type StatusFilter = 'ALL' | 'ACTIVE' | 'INACTIVE';

interface PendingConfirm {
  kind: 'ROLE' | 'TOGGLE_ACTIVE';
  item: StaffListItem;
  nextRole?: AssocStaffRole;
  nextActive?: boolean;
}

const inputCls =
  'h-10 w-full rounded-xl border border-white/25 bg-[#0a1128] px-3 text-sm text-white placeholder:text-slate-400 focus:border-[#facc15] focus:outline-none [color-scheme:dark]';

const optionStyle = { backgroundColor: '#0a1128', color: '#ffffff' };

function formatThaiDateTime(iso: string | null): string {
  if (!iso) return 'ยังไม่เคยเข้าสู่ระบบ';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('th-TH', {
    day: 'numeric',
    month: 'short',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function memberStatusSuffix(status: string): string {
  if (status === 'DECEASED') return ' (เสียชีวิต)';
  if (status === 'RESIGNED') return ' (ลาออก)';
  if (status === 'SUSPENDED') return ' (ระงับ)';
  if (status === 'PENDING') return ' (รออนุมัติ)';
  return '';
}

export function StaffRolesManager({
  slug,
  associationName,
  currentUserId,
  currentRole,
  canManage,
  initialStaff,
  linkableMembers,
}: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  // ฟอร์มเพิ่ม/เชิญกรรมการ
  const [emailInput, setEmailInput] = useState('');
  const [newRole, setNewRole] = useState<AssocStaffRole>('SECRETARY');
  const [newMemberId, setNewMemberId] = useState('');
  const [sendInviteIfMissing, setSendInviteIfMissing] = useState(false);

  // ตัวกรองรายการ
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [roleFilter, setRoleFilter] = useState<'ALL' | AssocStaffRole>('ALL');
  const [showRoleGuide, setShowRoleGuide] = useState(true);

  // Feedback & Modal
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    text: string;
    warning?: string;
  } | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(
    null
  );
  const [linkingItem, setLinkingItem] = useState<StaffListItem | null>(null);
  const [linkMemberPick, setLinkMemberPick] = useState('');
  const [linkSearch, setLinkSearch] = useState('');

  useEffect(() => {
    if (!pendingConfirm && !linkingItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPendingConfirm(null);
        setLinkingItem(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingConfirm, linkingItem]);

  const stats = useMemo(() => {
    const activeStaff = initialStaff.filter(
      (s) => s.isActive && s.role !== 'MEMBER'
    ).length;
    const activeAdmins = initialStaff.filter(
      (s) => s.isActive && s.role === 'ADMIN'
    ).length;
    const inactiveCount = initialStaff.filter((s) => !s.isActive).length;
    const linkedCount = initialStaff.filter((s) => Boolean(s.linkedMemberId)).length;
    return { activeStaff, activeAdmins, inactiveCount, linkedCount };
  }, [initialStaff]);

  const filteredStaff = useMemo(() => {
    const q = search.trim().toLowerCase();
    return initialStaff.filter((s) => {
      if (statusFilter === 'ACTIVE' && !s.isActive) return false;
      if (statusFilter === 'INACTIVE' && s.isActive) return false;
      if (roleFilter !== 'ALL' && s.role !== roleFilter) return false;
      if (!q) return true;
      return `${s.displayName} ${s.email} ${s.role} ${ROLE_META[s.role].labelTh} ${s.linkedMemberNo ?? ''} ${s.linkedMemberName ?? ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [initialStaff, search, statusFilter, roleFilter]);

  // รายชื่อสมาชิกที่เลือกผูกได้สำหรับฟอร์มเพิ่มใหม่ (เฉพาะยังไม่ผูกใครและไม่เสียชีวิต)
  const availableMembersForNew = useMemo(() => {
    return linkableMembers.filter((m) => !m.userId && m.status !== 'DECEASED');
  }, [linkableMembers]);

  // รายชื่อสมาชิกใน Modal ผูก/เปลี่ยน
  const membersForModal = useMemo(() => {
    if (!linkingItem) return [];
    const q = linkSearch.trim().toLowerCase();
    return linkableMembers.filter((m) => {
      // แสดงคนที่ยังไม่ผูกใคร หรือผูกอยู่กับบัญชีนี้แล้ว
      const selectable = !m.userId || m.userId === linkingItem.userId;
      if (!selectable) return false;
      if (m.status === 'DECEASED' && m.userId !== linkingItem.userId) return false;
      if (!q) return true;
      return `${m.memberNo ?? ''} ${m.fullName} ${m.email ?? ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [linkableMembers, linkingItem, linkSearch]);

  function handleAddSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await addOrInviteStaffAction({
        slug,
        email: emailInput,
        role: newRole,
        sendInviteIfMissing,
        memberId: newMemberId || null,
      });
      if (!res.ok) {
        setFeedback({ ok: false, text: res.error ?? 'บันทึกสิทธิ์ไม่สำเร็จ' });
        return;
      }
      setEmailInput('');
      setNewMemberId('');
      setFeedback({
        ok: true,
        text: res.message ?? 'บันทึกสิทธิ์เรียบร้อยแล้ว',
        warning: res.warning,
      });
      router.refresh();
    });
  }

  function requestRoleChange(item: StaffListItem, nextRole: AssocStaffRole) {
    if (nextRole === item.role) return;
    // เตือนก่อนตั้งเป็น ADMIN หรือเปลี่ยนออกจาก ADMIN
    if (nextRole === 'ADMIN' || item.role === 'ADMIN') {
      setPendingConfirm({ kind: 'ROLE', item, nextRole });
      return;
    }
    executeRoleChange(item.userId, nextRole);
  }

  function executeRoleChange(targetUserId: string, nextRole: AssocStaffRole) {
    setFeedback(null);
    startTransition(async () => {
      const res = await updateStaffRoleAction({
        slug,
        targetUserId,
        role: nextRole,
      });
      setPendingConfirm(null);
      if (!res.ok) {
        setFeedback({ ok: false, text: res.error ?? 'เปลี่ยนบทบาทไม่สำเร็จ' });
        return;
      }
      setFeedback({ ok: true, text: res.message ?? 'เปลี่ยนบทบาทเรียบร้อยแล้ว' });
      router.refresh();
    });
  }

  function executeToggleActive(targetUserId: string, nextActive: boolean) {
    setFeedback(null);
    startTransition(async () => {
      const res = await setStaffActiveAction({
        slug,
        targetUserId,
        isActive: nextActive,
      });
      setPendingConfirm(null);
      if (!res.ok) {
        setFeedback({ ok: false, text: res.error ?? 'ปรับสถานะสิทธิ์ไม่สำเร็จ' });
        return;
      }
      setFeedback({ ok: true, text: res.message ?? 'ปรับสถานะสิทธิ์เรียบร้อยแล้ว' });
      router.refresh();
    });
  }

  function openLinkModal(item: StaffListItem) {
    setLinkingItem(item);
    setLinkMemberPick(item.linkedMemberId ?? '');
    setLinkSearch('');
  }

  function executeLinkMember(memberId: string | null) {
    if (!linkingItem) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await linkStaffMemberAction({
        slug,
        targetUserId: linkingItem.userId,
        memberId,
      });
      if (!res.ok) {
        setFeedback({ ok: false, text: res.error ?? 'ผูกทะเบียนสมาชิกไม่สำเร็จ' });
        return;
      }
      setLinkingItem(null);
      setFeedback({ ok: true, text: res.message ?? 'บันทึกการผูกทะเบียนเรียบร้อยแล้ว' });
      router.refresh();
    });
  }

  const currentRoleMeta =
    currentRole in ROLE_META
      ? ROLE_META[currentRole as AssocStaffRole]
      : null;

  return (
    <div className="space-y-5">
      {/* Header + เมนูลัดหน้าตั้งค่า */}
      <header className="rounded-2xl border border-[#38bdf8]/40 bg-[#002B49] p-5 shadow-xl">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-cyan-200">
              <span>{associationName}</span>
              <span>•</span>
              <span className="font-mono text-amber-200">/{slug}</span>
              {currentRoleMeta && (
                <span
                  className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${currentRoleMeta.badgeClass}`}
                >
                  บทบาทคุณ: {currentRoleMeta.labelTh} ({currentRoleMeta.labelEn})
                </span>
              )}
            </div>
            <h1 className="flex items-center gap-2.5 text-xl font-bold text-white sm:text-2xl">
              <Shield className="h-6 w-6 shrink-0 text-[#facc15]" />
              จัดการสิทธิ์กรรมการ & ผู้ดูแลระบบ
            </h1>
            <p className="text-xs text-slate-200 sm:text-sm">
              Roles & Permissions — กำหนดสิทธิ์การเข้าถึงหลังบ้านแยกเฉพาะสมาคมนี้
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              href={`/smartassociation/${encodeURIComponent(slug)}/dashboard`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-[#0a1128] px-3 py-2 text-xs font-semibold text-white transition hover:border-cyan-300"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              แดชบอร์ด
            </Link>
            <Link
              href={`/smartassociation/${encodeURIComponent(slug)}/settings/profile`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-[#0a1128] px-3 py-2 text-xs font-semibold text-slate-100 transition hover:border-cyan-300"
            >
              <Settings className="h-3.5 w-3.5 text-cyan-200" />
              ข้อมูลสมาคม & ธีม
            </Link>
            <Link
              href={`/smartassociation/${encodeURIComponent(slug)}/settings/banners`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-[#0a1128] px-3 py-2 text-xs font-semibold text-slate-100 transition hover:border-cyan-300"
            >
              <ImageIcon className="h-3.5 w-3.5 text-emerald-200" />
              แบนเนอร์
            </Link>
          </div>
        </div>
      </header>

      {/* KPI สรุปจำนวนสิทธิ์ */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-cyan-400/40 bg-[#0d3b43] p-3.5 text-center">
          <div className="text-xs text-cyan-100">กรรมการเปิดใช้งาน</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#38bdf8]">
            {stats.activeStaff}
          </div>
          <div className="text-[11px] text-slate-200">ไม่รวม MEMBER</div>
        </div>
        <div className="rounded-xl border border-amber-400/50 bg-[#0d3b43] p-3.5 text-center">
          <div className="text-xs text-amber-100">ผู้ดูแลระบบ (ADMIN)</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#facc15]">
            {stats.activeAdmins}
          </div>
          <div className="text-[11px] text-slate-200">ควรมีอย่างน้อย 2 คน</div>
        </div>
        <div className="rounded-xl border border-emerald-400/40 bg-[#0d3b43] p-3.5 text-center">
          <div className="text-xs text-emerald-100">ผูกทะเบียนสมาชิกแล้ว</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#34d399]">
            {stats.linkedCount}
          </div>
          <div className="text-[11px] text-slate-200">เชื่อมกับ assoc.members</div>
        </div>
        <div className="rounded-xl border border-white/20 bg-[#0d3b43] p-3.5 text-center">
          <div className="text-xs text-slate-200">ระงับสิทธิ์ / หมดวาระ</div>
          <div className="mt-1 font-mono text-2xl font-bold text-white">
            {stats.inactiveCount}
          </div>
          <div className="text-[11px] text-slate-300">คงประวัติเดิมไว้</div>
        </div>
      </section>

      {/* กล่องแจ้งเตือนผลการดำเนินการ */}
      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.ok
              ? 'border-emerald-400/70 bg-emerald-950/90 text-emerald-100'
              : 'border-amber-400/70 bg-amber-950/90 text-amber-100'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1">
              <p className="font-semibold">{feedback.text}</p>
              {feedback.warning && (
                <p className="text-xs text-amber-200">{feedback.warning}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="rounded-lg p-1 text-slate-200 hover:bg-white/10"
              aria-label="ปิดข้อความแจ้งเตือน"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* โหมดอ่านอย่างเดียวสำหรับ role ที่ไม่ใช่ ADMIN */}
      {!canManage && (
        <div className="flex items-start gap-2.5 rounded-xl border border-cyan-400/50 bg-[#002B49] px-4 py-3 text-xs text-cyan-100 sm:text-sm">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#38bdf8]" />
          <p>
            คุณกำลังเปิดดูในโหมด <strong>อ่านอย่างเดียว (Read-only)</strong> — เฉพาะผู้ดูแลระบบ
            (<strong>ADMIN</strong>) ของสมาคมเท่านั้นที่เพิ่ม เปลี่ยนบทบาท ระงับสิทธิ์
            หรือผูกทะเบียนสมาชิกได้
          </p>
        </div>
      )}

      {/* ฟอร์มเพิ่ม/อัปเดตสิทธิ์กรรมการ (เฉพาะ ADMIN) */}
      {canManage && (
        <section className="rounded-2xl border border-[#f59e0b]/60 bg-[#002B49] p-5 shadow-lg">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-bold text-white sm:text-lg">
              <UserPlus className="h-5 w-5 text-[#facc15]" />
              เพิ่มหรือปรับสิทธิ์กรรมการด้วยอีเมล
            </h2>
            <span className="text-[11px] text-amber-200">
              แนะนำให้กรรมการเข้าสู่ระบบด้วย Google หรืออีเมลส่วนตัวก่อน ไม่ต้องตั้งรหัสผ่านแทน
            </span>
          </div>

          <form onSubmit={handleAddSubmit} className="space-y-3.5">
            <div className="grid gap-3 md:grid-cols-12">
              <div className="md:col-span-4">
                <label className="mb-1 block text-xs font-medium text-slate-200">
                  อีเมลบัญชี NiiVaa ของกรรมการ *
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="example@gmail.com"
                    className={`${inputCls} pl-9`}
                  />
                </div>
              </div>

              <div className="md:col-span-4">
                <label className="mb-1 block text-xs font-medium text-slate-200">
                  บทบาทหน้าที่ (Role) *
                </label>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as AssocStaffRole)}
                  className={inputCls}
                >
                  {ASSOC_ROLE_VALUES.map((r) => (
                    <option key={r} value={r} style={optionStyle}>
                      {ROLE_META[r].labelTh} ({ROLE_META[r].labelEn})
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-4">
                <label className="mb-1 block text-xs font-medium text-slate-200">
                  ผูกกับทะเบียนสมาชิก (ไม่บังคับ)
                </label>
                <select
                  value={newMemberId}
                  onChange={(e) => setNewMemberId(e.target.value)}
                  className={inputCls}
                >
                  <option value="" style={optionStyle}>
                    — ยังไม่ผูก / เลือกภายหลัง —
                  </option>
                  {availableMembersForNew.map((m) => (
                    <option key={m.id} value={m.id} style={optionStyle}>
                      {m.memberNo ? `[${m.memberNo}] ` : ''}
                      {m.fullName}
                      {memberStatusSuffix(m.status)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-200">
                <input
                  type="checkbox"
                  checked={sendInviteIfMissing}
                  onChange={(e) => setSendInviteIfMissing(e.target.checked)}
                  className="h-4 w-4 rounded border-white/40 bg-[#0a1128] accent-[#facc15]"
                />
                หากอีเมลนี้ยังไม่เคยสมัครบัญชี NiiVaa ให้ส่งอีเมลเชิญสร้างบัญชีอัตโนมัติ
              </label>

              <button
                type="submit"
                disabled={isPending}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#facc15] px-5 text-sm font-bold text-[#0a1128] shadow transition hover:bg-amber-300 disabled:opacity-50"
              >
                {isPending ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <UserPlus className="h-4 w-4" />
                )}
                บันทึกสิทธิ์กรรมการ
              </button>
            </div>

            <p className="rounded-lg border border-white/15 bg-[#0a1128]/70 px-3 py-2 text-[11px] leading-relaxed text-slate-200">
              <strong className="text-amber-200">สรุปสิทธิ์ {ROLE_META[newRole].labelTh}:</strong>{' '}
              {ROLE_META[newRole].summaryTh} • ลิงก์ให้กรรมการเข้าสู่ระบบครั้งแรก:{' '}
              <span className="font-mono text-cyan-200">
                https://niivaa.com/login?app=association
              </span>
            </p>
          </form>
        </section>
      )}

      {/* ตารางรายชื่อกรรมการและบัญชีที่ผูกสิทธิ์ */}
      <section className="overflow-hidden rounded-2xl border border-white/15 bg-[#002B49] shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 bg-[#092b31] px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-[#38bdf8]" />
            <h2 className="text-base font-bold text-white">
              รายชื่อกรรมการและผู้ใช้งาน ({filteredStaff.length} / {initialStaff.length})
            </h2>
          </div>

          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="relative min-w-[200px] flex-1 sm:w-56">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหาชื่อ อีเมล เลขสมาชิก..."
                className="h-9 w-full rounded-lg border border-white/25 bg-[#0a1128] pl-9 pr-3 text-xs text-white placeholder:text-slate-400 focus:border-[#facc15] focus:outline-none"
              />
            </div>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'ALL' | AssocStaffRole)}
              className="h-9 rounded-lg border border-white/25 bg-[#0a1128] px-2.5 text-xs text-white focus:border-[#facc15] focus:outline-none [color-scheme:dark]"
            >
              <option value="ALL" style={optionStyle}>
                ทุกบทบาท
              </option>
              {ASSOC_ROLE_VALUES.map((r) => (
                <option key={r} value={r} style={optionStyle}>
                  {ROLE_META[r].labelTh} ({r})
                </option>
              ))}
            </select>

            <div className="flex gap-1 text-xs">
              {(
                [
                  ['ALL', 'ทั้งหมด'],
                  ['ACTIVE', 'เปิดใช้'],
                  ['INACTIVE', 'ระงับ'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(key)}
                  className={`rounded-lg border px-2.5 py-1.5 font-semibold transition ${
                    statusFilter === key
                      ? 'border-[#facc15] bg-[#facc15] text-[#0a1128]'
                      : 'border-white/25 bg-[#0a1128] text-slate-100 hover:border-white/50'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-xs sm:text-sm">
            <thead className="border-b border-white/15 bg-[#0a1128]/70 text-xs text-amber-200">
              <tr>
                <th className="px-4 py-3">บัญชีผู้ใช้งาน</th>
                <th className="px-3 py-3">ทะเบียนสมาชิกที่ผูก</th>
                <th className="px-3 py-3">บทบาท (Role)</th>
                <th className="px-3 py-3 text-center">สถานะ</th>
                <th className="px-3 py-3">เข้าใช้ล่าสุด</th>
                {canManage && <th className="px-4 py-3 text-right">จัดการ</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {filteredStaff.length === 0 ? (
                <tr>
                  <td
                    colSpan={canManage ? 6 : 5}
                    className="px-4 py-10 text-center text-sm text-slate-300"
                  >
                    ไม่พบรายชื่อกรรมการที่ตรงกับตัวกรอง
                  </td>
                </tr>
              ) : (
                filteredStaff.map((item) => {
                  const isSelf = item.userId === currentUserId;
                  const meta = ROLE_META[item.role];

                  return (
                    <tr
                      key={item.userId}
                      className={`transition hover:bg-white/5 ${
                        item.isActive ? '' : 'opacity-75'
                      }`}
                    >
                      <td className="px-4 py-3 align-top">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-white">
                            {item.displayName}
                          </span>
                          {isSelf && (
                            <span className="rounded border border-cyan-300/60 bg-cyan-950 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-100">
                              บัญชีคุณ
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 font-mono text-xs text-slate-300">
                          {item.email}
                        </div>
                      </td>

                      <td className="px-3 py-3 align-top">
                        {item.linkedMemberName ? (
                          <div className="space-y-0.5">
                            <div className="text-xs font-medium text-emerald-200">
                              {item.linkedMemberNo ? `[${item.linkedMemberNo}] ` : ''}
                              {item.linkedMemberName}
                              {item.linkedMemberStatus
                                ? memberStatusSuffix(item.linkedMemberStatus)
                                : ''}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">ยังไม่ผูกทะเบียน</span>
                        )}
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => openLinkModal(item)}
                            className="mt-1 inline-flex items-center gap-1 rounded border border-white/20 bg-[#0a1128] px-2 py-0.5 text-[11px] text-cyan-200 transition hover:border-cyan-300"
                          >
                            <Link2 className="h-3 w-3" />
                            {item.linkedMemberId ? 'เปลี่ยน / ยกเลิก' : 'ผูกทะเบียน'}
                          </button>
                        )}
                      </td>

                      <td className="px-3 py-3 align-top">
                        {canManage ? (
                          <select
                            value={item.role}
                            disabled={isPending || isSelf}
                            title={
                              isSelf
                                ? 'ไม่สามารถเปลี่ยนบทบาทของบัญชีตัวเองได้'
                                : 'เลือกบทบาทใหม่'
                            }
                            onChange={(e) =>
                              requestRoleChange(item, e.target.value as AssocStaffRole)
                            }
                            className="h-9 rounded-lg border border-white/25 bg-[#0a1128] px-2.5 text-xs font-semibold text-white focus:border-[#facc15] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 [color-scheme:dark]"
                          >
                            {ASSOC_ROLE_VALUES.map((r) => (
                              <option key={r} value={r} style={optionStyle}>
                                {ROLE_META[r].labelTh} ({r})
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}
                          >
                            {meta.labelTh} ({meta.labelEn})
                          </span>
                        )}
                      </td>

                      <td className="px-3 py-3 text-center align-top">
                        {item.isActive ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/60 bg-emerald-950/90 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200">
                            <CheckCircle2 className="h-3 w-3" />
                            เปิดใช้งาน
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-slate-400/40 bg-slate-900 px-2.5 py-0.5 text-[11px] font-semibold text-slate-300">
                            <Ban className="h-3 w-3" />
                            ระงับสิทธิ์
                          </span>
                        )}
                      </td>

                      <td className="px-3 py-3 align-top text-xs text-slate-300">
                        {formatThaiDateTime(item.lastSignInAt)}
                      </td>

                      {canManage && (
                        <td className="px-4 py-3 text-right align-top">
                          {isSelf ? (
                            <span className="text-[11px] text-slate-400">
                              ป้องกันล็อกตัวเอง
                            </span>
                          ) : item.isActive ? (
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() =>
                                setPendingConfirm({
                                  kind: 'TOGGLE_ACTIVE',
                                  item,
                                  nextActive: false,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-400/60 bg-amber-950/80 px-2.5 py-1.5 text-xs font-semibold text-amber-100 transition hover:bg-amber-900 disabled:opacity-50"
                            >
                              <Ban className="h-3.5 w-3.5" />
                              ระงับสิทธิ์
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => executeToggleActive(item.userId, true)}
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/60 bg-emerald-950/80 px-2.5 py-1.5 text-xs font-semibold text-emerald-100 transition hover:bg-emerald-900 disabled:opacity-50"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              เปิดอีกครั้ง
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* คู่มือสรุปขอบเขตสิทธิ์จริงตาม RLS */}
      <section className="overflow-hidden rounded-2xl border border-white/15 bg-[#002B49]">
        <button
          type="button"
          onClick={() => setShowRoleGuide((v) => !v)}
          className="flex w-full items-center justify-between px-4 py-3 text-left sm:px-5"
        >
          <span className="flex items-center gap-2 text-sm font-bold text-white">
            <Info className="h-4 w-4 text-[#facc15]" />
            ตารางอธิบายสิทธิ์ของแต่ละบทบาท (อิงตาม RLS ฐานข้อมูลปัจจุบัน)
          </span>
          {showRoleGuide ? (
            <ChevronUp className="h-4 w-4 text-slate-300" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-300" />
          )}
        </button>

        {showRoleGuide && (
          <div className="space-y-3 border-t border-white/15 px-4 py-4 sm:px-5">
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {ASSOC_ROLE_VALUES.map((r) => {
                const meta = ROLE_META[r];
                return (
                  <div
                    key={r}
                    className="space-y-2 rounded-xl border border-white/15 bg-[#0a1128]/80 p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${meta.badgeClass}`}
                      >
                        {meta.labelTh} ({meta.labelEn})
                      </span>
                    </div>
                    <p className="text-xs text-slate-200">{meta.summaryTh}</p>
                    <ul className="space-y-1 text-[11px] text-slate-300">
                      {meta.permissions.map((perm) => (
                        <li key={perm} className="flex gap-1.5">
                          <span className="text-emerald-300">•</span>
                          <span>{perm}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>

            <div className="rounded-xl border border-amber-400/50 bg-amber-950/75 px-3.5 py-2.5 text-xs text-amber-100">
              <strong className="text-amber-200">ข้อควรรู้ด้าน RLS ปัจจุบัน:</strong>{' '}
              ตารางรุ่นใหม่บางส่วน (เช่น แบบสำรวจกิจกรรม, รายจ่ายกิจกรรม, ใบเสร็จ/สลิปการชำระอื่นๆ)
              ใช้เงื่อนไข <code>role &lt;&gt; &apos;MEMBER&apos;</code> ดังนั้นหากต้องการให้{' '}
              <strong>AUDITOR</strong> ดูอย่างเดียวโดยแก้ไขข้อมูลส่วนนี้ไม่ได้ ควรปรับ RLS
              ของกลุ่มตารางดังกล่าวแยกสิทธิ์เขียนออกภายหลังครับ
            </div>
          </div>
        )}
      </section>

      {/* Modal ยืนยันการเปลี่ยนบทบาท ADMIN หรือระงับสิทธิ์ */}
      {pendingConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPendingConfirm(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md space-y-4 rounded-2xl border-2 border-[#facc15] bg-[#002B49] p-5 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-[#facc15]" />
              <div className="space-y-1">
                <h3 className="text-base font-bold text-white">
                  {pendingConfirm.kind === 'TOGGLE_ACTIVE'
                    ? 'ยืนยันการระงับสิทธิ์กรรมการ'
                    : 'ยืนยันการเปลี่ยนสิทธิ์ผู้ดูแลระบบ'}
                </h3>
                <p className="text-xs leading-relaxed text-slate-200">
                  {pendingConfirm.kind === 'TOGGLE_ACTIVE' ? (
                    <>
                      ต้องการระงับสิทธิ์ของ{' '}
                      <strong className="text-white">
                        {pendingConfirm.item.displayName} ({pendingConfirm.item.email})
                      </strong>{' '}
                      หรือไม่? บัญชีนี้จะเข้าหน้าหลังบ้านสมาคมไม่ได้ชั่วคราว
                      แต่ประวัติเอกสารเดิมจะยังอยู่ครบและเปิดใช้งานกลับได้ภายหลัง
                    </>
                  ) : (
                    <>
                      ต้องการเปลี่ยนบทบาทของ{' '}
                      <strong className="text-white">
                        {pendingConfirm.item.displayName} ({pendingConfirm.item.email})
                      </strong>{' '}
                      จาก <strong>{pendingConfirm.item.role}</strong> เป็น{' '}
                      <strong className="text-amber-200">{pendingConfirm.nextRole}</strong>{' '}
                      หรือไม่?
                      {pendingConfirm.nextRole === 'ADMIN' && (
                        <span className="mt-1 block text-amber-200">
                          ผู้ได้รับสิทธิ์ ADMIN จะสามารถเพิ่มหรือระงับสิทธิ์กรรมการท่านอื่นในสมาคมนี้ได้
                        </span>
                      )}
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className="rounded-xl border border-white/25 bg-[#0a1128] px-4 py-2 text-xs font-semibold text-white hover:border-white"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={() => {
                  if (pendingConfirm.kind === 'TOGGLE_ACTIVE') {
                    executeToggleActive(pendingConfirm.item.userId, false);
                  } else if (pendingConfirm.nextRole) {
                    executeRoleChange(
                      pendingConfirm.item.userId,
                      pendingConfirm.nextRole
                    );
                  }
                }}
                className="rounded-xl bg-[#facc15] px-4 py-2 text-xs font-bold text-[#0a1128] hover:bg-amber-300 disabled:opacity-50"
              >
                {isPending ? 'กำลังดำเนินการ...' : 'ยืนยันดำเนินการ'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal ผูก/เปลี่ยนทะเบียนสมาชิก */}
      {linkingItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setLinkingItem(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border-2 border-[#38bdf8]/70 bg-[#002B49] text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 border-b border-white/15 bg-[#092b31] px-5 py-3.5">
              <div>
                <h3 className="text-base font-bold text-white">ผูกบัญชีเข้ากับทะเบียนสมาชิก</h3>
                <p className="font-mono text-xs text-cyan-200">{linkingItem.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setLinkingItem(null)}
                className="rounded-lg border border-white/25 p-1.5 text-slate-200 hover:border-white"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 p-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="search"
                  value={linkSearch}
                  onChange={(e) => setLinkSearch(e.target.value)}
                  placeholder="พิมพ์เลขสมาชิก ชื่อ หรือสกุลเพื่อค้นหา..."
                  className={`${inputCls} h-9 pl-9`}
                />
              </div>

              <div className="max-h-64 space-y-1 overflow-y-auto rounded-xl border border-white/15 bg-[#0a1128] p-2">
                {membersForModal.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-300">
                    ไม่พบทะเบียนสมาชิกที่ว่างหรือตรงกับคำค้นหา
                  </p>
                ) : (
                  membersForModal.map((m) => {
                    const selected = linkMemberPick === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setLinkMemberPick(m.id)}
                        className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition ${
                          selected
                            ? 'border border-[#facc15] bg-[#facc15]/20 text-white'
                            : 'border border-transparent text-slate-200 hover:bg-white/10'
                        }`}
                      >
                        <span>
                          <span className="mr-1.5 font-mono text-cyan-200">
                            {m.memberNo ? `[${m.memberNo}]` : '[-]'}
                          </span>
                          {m.fullName}
                          {memberStatusSuffix(m.status)}
                        </span>
                        {selected && (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#facc15]" />
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/15 bg-[#092b31] px-4 py-3">
              {linkingItem.linkedMemberId ? (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => executeLinkMember(null)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/60 bg-amber-950/80 px-3 py-2 text-xs font-semibold text-amber-100 hover:bg-amber-900 disabled:opacity-50"
                >
                  <Unlink className="h-3.5 w-3.5" />
                  ยกเลิกการผูกเดิม
                </button>
              ) : (
                <span />
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setLinkingItem(null)}
                  className="rounded-xl border border-white/25 bg-[#0a1128] px-4 py-2 text-xs font-semibold text-white hover:border-white"
                >
                  ปิด
                </button>
                <button
                  type="button"
                  disabled={isPending || !linkMemberPick}
                  onClick={() => executeLinkMember(linkMemberPick)}
                  className="rounded-xl bg-[#facc15] px-4 py-2 text-xs font-bold text-[#0a1128] hover:bg-amber-300 disabled:opacity-50"
                >
                  {isPending ? 'กำลังบันทึก...' : 'บันทึกการผูกทะเบียน'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}