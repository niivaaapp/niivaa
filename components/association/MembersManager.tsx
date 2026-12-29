// components/association/MembersManager.tsx
'use client';

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle2,
  FolderCog,
  Pencil,
  Printer,
  Save,
  Search,
  ShieldCheck,
  UserCheck,
  Users,
  X,Receipt
} from 'lucide-react';
import {
  approveMemberAction,
  saveBeneficiariesAction,
  updateMemberProfileAction,
  updateMemberStatusAction,
} from '@/app/(association)/smartassociation/[slug]/members/actions';
import {
  GENDER_OPTIONS,
  MEMBER_STATUS_META,
  RELATIONSHIP_OPTIONS,
  calcAgeYears,
  formatThaiDate,
  getBangkokTodayISO,
  getMemberStatusMeta,
  getRelationshipLabel,
  type GenderCode,
  type MemberStatus,
  type RelationshipCode,
} from '@/lib/association/member-welfare-utils';
import { getReadableTextColor } from '@/lib/association/theme-utils';
import type { AssocRole, LogoBgMode } from '@/lib/association/theme-presets';
import { LogoAvatar } from './LogoAvatar';

export interface BeneficiaryItem {
  id: string;
  member_id: string;
  priority: 1 | 2;
  full_name: string;
  gender: GenderCode | null;
  relationship: RelationshipCode;
  relationship_other: string | null;
  phone: string | null;
  address_text: string | null;
  is_deceased: boolean;
  deceased_date: string | null;
}

export interface MemberRow {
  id: string;
  member_no: string | null;
  prefix: string | null;
  first_name: string;
  last_name: string;
  national_id_masked: string | null;
  phone: string | null;
  email: string | null;
  address_line: string | null;
  subdistrict: string | null;
  district: string | null;
  province: string | null;
  postal_code: string | null;
  address_text: string | null;
  birth_date: string | null;
  joined_date: string | null;
  note: string | null;
  status: MemberStatus;
  application_source: string | null;
  created_at: string;
}

interface MembersManagerProps {
  association: {
    id: string;
    slug: string;
    name_th: string;
    logo_url: string | null;
    logo_bg_mode: LogoBgMode;
    dues_label: string;
    annual_dues_rate: number | string;
    tracking_start_year_be: number | null;
  };
  theme: {
    bgPrimary: string;
    bgModal: string;
    borderAccent: string;
    btnPrimary: string;
  };
  members: MemberRow[];
  beneficiaries: BeneficiaryItem[];
  sensitiveIdMap: Record<string, string>;
  role: AssocRole;
  suggestedNextMemberNo: string;
}

const INPUT_CLS = [
  'h-10 w-full rounded-lg border border-white/20 px-3 text-sm text-white',
  'bg-[#0a1128] placeholder:text-slate-400',
  'focus:border-[var(--assoc-border,#98FB98)] focus:outline-none',
  'disabled:cursor-not-allowed disabled:opacity-60',
].join(' ');

const TEXTAREA_CLS = [
  'w-full rounded-lg border border-white/20 p-3 text-sm text-white',
  'bg-[#0a1128] placeholder:text-slate-400',
  'focus:border-[var(--assoc-border,#98FB98)] focus:outline-none',
  'disabled:opacity-60',
].join(' ');

const LABEL_CLS = 'mb-1 block text-xs font-medium text-slate-200';

type BeneficiaryFormState = {
  fullName: string;
  gender: GenderCode | '';
  relationship: RelationshipCode | '';
  relationshipOther: string;
  phone: string;
  addressText: string;
  isDeceased: boolean;
  deceasedDate: string;
};

function toBeneficiaryForm(
  item?: BeneficiaryItem,
  defaultRel: RelationshipCode | '' = ''
): BeneficiaryFormState {
  return {
    fullName: item?.full_name ?? '',
    gender: item?.gender ?? '',
    relationship: item?.relationship ?? defaultRel,
    relationshipOther: item?.relationship_other ?? '',
    phone: item?.phone ?? '',
    addressText: item?.address_text ?? '',
    isDeceased: item?.is_deceased ?? false,
    deceasedDate: item?.deceased_date ? item.deceased_date.slice(0, 10) : '',
  };
}

function getEntitledBeneficiary(list: BeneficiaryItem[]) {
  const b1 = list.find((b) => b.priority === 1);
  const b2 = list.find((b) => b.priority === 2);
  if (b1 && !b1.is_deceased) {
    return { item: b1, label: 'สิทธิ์หลัก (รายที่ 1)', escalated: false };
  }
  if (b1 && b1.is_deceased && b2 && !b2.is_deceased) {
    return {
      item: b2,
      label: 'เลื่อนสิทธิ์ (รายที่ 2 แทนรายที่ 1 เสียชีวิต)',
      escalated: true,
    };
  }
  if (b1 && b1.is_deceased) {
    return { item: null, label: 'รายที่ 1 เสียชีวิต (ไม่มีรายที่ 2)', escalated: true };
  }
  return { item: null, label: 'ยังไม่ระบุ', escalated: false };
}

export function MembersManager({
  association,
  theme,
  members,
  beneficiaries,
  sensitiveIdMap,
  role,
  suggestedNextMemberNo,
}: MembersManagerProps) {
  const router = useRouter();
  const btnText = getReadableTextColor(theme.btnPrimary);
  const [isPending, startTransition] = useTransition();

  const canApprove = ['ADMIN', 'PRESIDENT', 'REGISTRAR'].includes(role);
  const canEditData = ['ADMIN', 'REGISTRAR'].includes(role);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | MemberStatus>('ALL');
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  // Modal state: approve
  const [approveTarget, setApproveTarget] = useState<MemberRow | null>(null);
  const [approveNo, setApproveNo] = useState(suggestedNextMemberNo);
  const [approveDate, setApproveDate] = useState(getBangkokTodayISO());

  // Modal state: edit member + beneficiaries
  const [editTarget, setEditTarget] = useState<MemberRow | null>(null);
  const [editTab, setEditTab] = useState<'profile' | 'beneficiaries'>('profile');
  const [revealFullId, setRevealFullId] = useState(false);

  const [memberForm, setMemberForm] = useState({
    memberNo: '',
    prefix: '',
    firstName: '',
    lastName: '',
    birthDate: '',
    joinedDate: '',
    phone: '',
    email: '',
    addressLine: '',
    subdistrict: '',
    district: '',
    province: '',
    postalCode: '',
    note: '',
    status: 'PENDING' as MemberStatus,
  });

  const [b1Form, setB1Form] = useState<BeneficiaryFormState>(() =>
    toBeneficiaryForm(undefined, 'WIFE')
  );
  const [b2Form, setB2Form] = useState<BeneficiaryFormState>(() =>
    toBeneficiaryForm(undefined, '')
  );

  const benByMember = useMemo(() => {
    const map = new Map<string, BeneficiaryItem[]>();
    for (const b of beneficiaries) {
      const arr = map.get(b.member_id) ?? [];
      arr.push(b);
      map.set(b.member_id, arr);
    }
    return map;
  }, [beneficiaries]);

  const counts = useMemo(() => {
    let active = 0;
    let pending = 0;
    const ages: number[] = [];
    for (const m of members) {
      if (m.status === 'ACTIVE') active += 1;
      if (m.status === 'PENDING') pending += 1;
      const age = calcAgeYears(m.birth_date);
      if (age !== null && m.status === 'ACTIVE') ages.push(age);
    }
    const avgAge =
      ages.length > 0
        ? Math.round((ages.reduce((a, b) => a + b, 0) / ages.length) * 10) / 10
        : null;
    return { total: members.length, active, pending, avgAge };
  }, [members]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return members.filter((m) => {
      if (statusFilter !== 'ALL' && m.status !== statusFilter) return false;
      if (!q) return true;
      const full = `${m.prefix ?? ''} ${m.first_name} ${m.last_name}`.toLowerCase();
      return (
        full.includes(q) ||
        (m.member_no ?? '').toLowerCase().includes(q) ||
        (m.phone ?? '').toLowerCase().includes(q)
      );
    });
  }, [members, query, statusFilter]);

  function openApprove(m: MemberRow) {
    setApproveTarget(m);
    setApproveNo(m.member_no || suggestedNextMemberNo);
    setApproveDate(m.joined_date?.slice(0, 10) || getBangkokTodayISO());
    setMessage(null);
  }

  function openEdit(m: MemberRow, initialTab: 'profile' | 'beneficiaries' = 'profile') {
    const bList = benByMember.get(m.id) ?? [];
    setEditTarget(m);
    setEditTab(initialTab);
    setRevealFullId(false);
    setMemberForm({
      memberNo: m.member_no ?? '',
      prefix: m.prefix ?? '',
      firstName: m.first_name,
      lastName: m.last_name,
      birthDate: m.birth_date ? m.birth_date.slice(0, 10) : '',
      joinedDate: m.joined_date ? m.joined_date.slice(0, 10) : '',
      phone: m.phone ?? '',
      email: m.email ?? '',
      addressLine: m.address_line ?? '',
      subdistrict: m.subdistrict ?? '',
      district: m.district ?? '',
      province: m.province ?? '',
      postalCode: m.postal_code ?? '',
      note: m.note ?? '',
      status: m.status,
    });
    setB1Form(
      toBeneficiaryForm(
        bList.find((b) => b.priority === 1),
        'WIFE'
      )
    );
    setB2Form(
      toBeneficiaryForm(
        bList.find((b) => b.priority === 2),
        ''
      )
    );
    setMessage(null);
  }

  function submitApprove() {
    if (!approveTarget) return;
    setMessage(null);
    startTransition(async () => {
      const res = await approveMemberAction({
        associationId: association.id,
        memberId: approveTarget.id,
        memberNo: approveNo,
        joinedDate: approveDate,
      });
      if (!res.ok) {
        setMessage({ type: 'err', text: res.error });
        return;
      }
      setApproveTarget(null);
      setMessage({ type: 'ok', text: `อนุมัติสมาชิกเลขที่ ${approveNo} เรียบร้อยแล้ว` });
      router.refresh();
    });
  }

  function submitReject(m: MemberRow) {
    setMessage(null);
    startTransition(async () => {
      const res = await updateMemberStatusAction({
        associationId: association.id,
        memberId: m.id,
        status: 'REJECTED',
      });
      if (!res.ok) {
        setMessage({ type: 'err', text: res.error });
        return;
      }
      setMessage({ type: 'ok', text: `ปรับสถานะเป็นไม่อนุมัติแล้ว` });
      router.refresh();
    });
  }

  function submitProfile() {
    if (!editTarget) return;
    setMessage(null);
    startTransition(async () => {
      const res = await updateMemberProfileAction({
        associationId: association.id,
        memberId: editTarget.id,
        ...memberForm,
      });
      if (!res.ok) {
        setMessage({ type: 'err', text: res.error });
        return;
      }
      setMessage({ type: 'ok', text: 'บันทึกข้อมูลสมาชิกเรียบร้อยแล้ว' });
      router.refresh();
    });
  }

  function submitBeneficiaries() {
    if (!editTarget) return;
    setMessage(null);
    startTransition(async () => {
      const res = await saveBeneficiariesAction({
        associationId: association.id,
        memberId: editTarget.id,
        beneficiary1: b1Form,
        beneficiary2: b2Form,
      });
      if (!res.ok) {
        setMessage({ type: 'err', text: res.error });
        return;
      }
      setMessage({
        type: 'ok',
        text: 'บันทึกข้อมูลผู้รับประโยชน์ทั้ง 2 ลำดับเรียบร้อยแล้ว',
      });
      router.refresh();
    });
  }

  const annualRate = Number(association.annual_dues_rate) || 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div
        className={[
          'flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-5',
          'border-[var(--assoc-border,#98FB98)]/40 bg-[var(--assoc-modal,#002B49)]',
        ].join(' ')}
      >
        <div className="flex items-center gap-3.5">
          <LogoAvatar
            src={association.logo_url}
            alt={association.name_th}
            mode={association.logo_bg_mode}
            sizeClass="h-12 w-12"
          />
          <div>
            <h1 className="text-xl font-bold text-white">ทะเบียนสมาชิก & สวัสดิการ</h1>
            <p className="text-xs text-slate-300">
              {association.name_th} • {association.dues_label}{' '}
              {annualRate > 0 ? `(${annualRate.toLocaleString('th-TH')} บาท/ปี)` : ''}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/smartassociation/${encodeURIComponent(association.slug)}/finance/dues`}
            title="บันทึกการชำระเงินค่าบำรุง"
            className={[
              'inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-emerald-400/70',
              'bg-emerald-500/15 px-2 py-1 text-[11px] font-semibold leading-none text-emerald-100',
              'transition hover:border-emerald-300 hover:bg-emerald-500/25',
            ].join(' ')}
          >
            <Receipt className="h-3 w-3 shrink-0" />
            ชำระค่าบำรุง
          </Link>
          <Link
            href={`/smartassociation/${association.slug}/dashboard`}
            className={[
              'inline-flex items-center gap-1.5 rounded-lg border border-white/20',
              'px-3 py-1.5 text-xs font-medium text-white',
              'hover:border-[var(--assoc-border,#98FB98)]',
            ].join(' ')}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            แดชบอร์ด
          </Link>
          <Link
            href={`/smartassociation/${association.slug}/finance/categories`}
            className={[
              'inline-flex items-center gap-1.5 rounded-lg border border-cyan-300/60',
              'bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-200',
              'hover:bg-cyan-500/20',
            ].join(' ')}
          >
            <FolderCog className="h-3.5 w-3.5" />
            หมวดรับ–จ่าย & อัตราเงิน
          </Link>
          <Link
            href={`/smartassociation/${association.slug}/print/dues-register`}
            target="_blank"
            className={[
              'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5',
              'text-xs font-semibold shadow hover:brightness-110',
            ].join(' ')}
            style={{ backgroundColor: theme.btnPrimary, color: btnText }}
          >
            <Printer className="h-3.5 w-3.5" />
            พิมพ์รายงาน A4 ชำระรายปี
          </Link>
          <Link
            href={`/smartassociation/${association.slug}/print/application`}
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-300/60 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-100 hover:bg-cyan-500/20"
          >
            ใบสมัครเปล่า A4
          </Link>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'รายชื่อในระบบทั้งหมด', value: `${counts.total.toLocaleString('th-TH')} คน` },
          { label: 'สมาชิกปกติ (Active)', value: `${counts.active.toLocaleString('th-TH')} คน` },
          { label: 'รออนุมัติ (Pending)', value: `${counts.pending.toLocaleString('th-TH')} คน` },
          {
            label: 'อายุเฉลี่ยสมาชิกปกติ',
            value: counts.avgAge !== null ? `${counts.avgAge} ปี` : '-',
          },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className={[
              'rounded-xl border border-white/15 p-4',
              'bg-[var(--assoc-modal,#002B49)]/85',
            ].join(' ')}
          >
            <p className="text-xs text-slate-300">{kpi.label}</p>
            <p
              className="mt-1 text-xl font-bold"
              style={{ color: kpi.label.includes('รออนุมัติ') && counts.pending > 0 ? '#F5B041' : '#ffffff' }}
            >
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {message && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${message.type === 'ok'
            ? 'border-[#98FB98]/70 bg-[#008080]/20 text-[#98FB98]'
            : 'border-amber-400/70 bg-amber-500/15 text-amber-200'
            }`}
        >
          {message.text}
        </div>
      )}

      {/* Search & Filter */}
      <div
        className={[
          'flex flex-wrap items-center gap-3 rounded-2xl border border-white/15 p-4',
          'bg-[var(--assoc-modal,#002B49)]/85',
        ].join(' ')}
      >
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            className={`${INPUT_CLS} pl-9`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ค้นหาชื่อ, นามสกุล, เลขสมาชิก หรือเบอร์โทรศัพท์..."
          />
        </div>
        <select
          className={`${INPUT_CLS} w-auto min-w-[160px]`}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'ALL' | MemberStatus)}
        >
          <option value="ALL" className="bg-[#0a1128] text-white">
            สถานะทั้งหมด
          </option>
          {(Object.keys(MEMBER_STATUS_META) as MemberStatus[]).map((st) => (
            <option key={st} value={st} className="bg-[#0a1128] text-white">
              {MEMBER_STATUS_META[st].label}
            </option>
          ))}
        </select>
        <Link
          href={`/a/${association.slug}/register`}
          target="_blank"
          className="text-xs text-cyan-200 underline hover:text-[#98FB98]"
        >
          เปิดฟอร์มสมัครออนไลน์
        </Link>
      </div>

      {/* Table */}
      <div
        className={[
          'overflow-hidden rounded-2xl border border-white/15',
          'bg-[var(--assoc-modal,#002B49)]/90',
        ].join(' ')}
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="border-b border-white/15 bg-[#0B1528]/70 text-xs text-slate-300">
              <tr>
                <th className="px-4 py-3">เลขสมาชิก</th>
                <th className="px-4 py-3">ชื่อ - สกุล / ยศ</th>
                <th className="px-4 py-3">โทร / อายุ</th>
                <th className="px-4 py-3">ผู้รับสิทธิ์ปัจจุบัน</th>
                <th className="px-4 py-3">สถานะ</th>
                <th className="px-4 py-3 text-right">การจัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-300">
                    ไม่พบรายชื่อสมาชิกตามเงื่อนไขที่ค้นหา
                  </td>
                </tr>
              ) : (
                filtered.map((m) => {
                  const st = getMemberStatusMeta(m.status);
                  const age = calcAgeYears(m.birth_date);
                  const benList = benByMember.get(m.id) ?? [];
                  const entitled = getEntitledBeneficiary(benList);
                  return (
                    <tr key={m.id} className="hover:bg-white/[0.03]">
                      <td className="px-4 py-3 font-mono text-xs text-cyan-200">
                        {m.member_no || '-'}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-white">
                          {`${m.prefix ?? ''}${m.first_name} ${m.last_name}`.trim()}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          สมัคร {formatThaiDate(m.joined_date || m.created_at)}
                          {m.application_source === 'PUBLIC_FORM' ? ' • ออนไลน์' : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-200">
                        <p>{m.phone || '-'}</p>
                        <p className="text-slate-400">
                          {age !== null ? `อายุ ${age} ปี` : 'ไม่ระบุวันเกิด'}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {entitled.item ? (
                          <div>
                            <p className="font-medium text-white">
                              {entitled.item.full_name} (
                              {getRelationshipLabel(
                                entitled.item.relationship,
                                entitled.item.relationship_other
                              )}
                              )
                            </p>
                            <p
                              className={
                                entitled.escalated
                                  ? 'text-[11px] text-amber-300'
                                  : 'text-[11px] text-[#98FB98]'
                              }
                            >
                              {entitled.label}
                            </p>
                          </div>
                        ) : (
                          <span className="text-[11px] text-amber-200">
                            {entitled.label}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${st.badgeCls}`}
                        >
                          {st.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          {m.status === 'PENDING' && canApprove && (
                            <button
                              type="button"
                              onClick={() => openApprove(m)}
                              className={[
                                'inline-flex items-center gap-1 rounded-lg border',
                                'border-[#98FB98]/70 bg-[#008080]/35 px-2.5 py-1',
                                'text-xs font-medium text-[#98FB98] hover:bg-[#008080]/55',
                              ].join(' ')}
                            >
                              <UserCheck className="h-3.5 w-3.5" />
                              อนุมัติ
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEdit(m, 'profile')}
                            className={[
                              'inline-flex items-center gap-1 rounded-lg border border-white/20',
                              'px-2.5 py-1 text-xs text-white hover:border-cyan-300',
                            ].join(' ')}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            {canEditData ? 'แก้ไข' : 'ดูข้อมูล'}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(m, 'beneficiaries')}
                            className={[
                              'inline-flex items-center gap-1 rounded-lg border',
                              'border-cyan-300/50 bg-cyan-500/10 px-2.5 py-1',
                              'text-xs text-cyan-200 hover:bg-cyan-500/20',
                            ].join(' ')}
                          >
                            <Users className="h-3.5 w-3.5" />
                            ผู้รับประโยชน์
                          </button>
                          <Link
                            href={`/smartassociation/${association.slug}/print/member-welfare/${m.id}`}
                            target="_blank"
                            className={[
                              'inline-flex items-center gap-1 rounded-lg border border-white/20',
                              'px-2.5 py-1 text-xs text-slate-200 hover:border-[var(--assoc-border)]',
                            ].join(' ')}
                          >
                            <Printer className="h-3.5 w-3.5" />
                            A4
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Approve Modal */}
      {approveTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div
            className={[
              'w-full max-w-md space-y-4 rounded-2xl border p-5 shadow-2xl',
              'border-[var(--assoc-border,#98FB98)]/60 bg-[var(--assoc-modal,#002B49)]',
            ].join(' ')}
          >
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-bold text-white">
                <CheckCircle2 className="h-5 w-5 text-[#98FB98]" />
                อนุมัติผู้สมัครสมาชิก
              </h2>
              <button
                type="button"
                onClick={() => setApproveTarget(null)}
                className="rounded-lg border border-white/15 p-1 text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-sm text-slate-200">
              {`${approveTarget.prefix ?? ''}${approveTarget.first_name} ${approveTarget.last_name}`.trim()}
            </p>
            <div>
              <label className={LABEL_CLS}>เลขที่สมาชิก *</label>
              <input
                className={`${INPUT_CLS} font-mono`}
                value={approveNo}
                onChange={(e) => setApproveNo(e.target.value)}
                placeholder="เช่น 001 หรือ 69-001"
              />
            </div>
            <div>
              <label className={LABEL_CLS}>วันที่รับเข้าเป็นสมาชิก</label>
              <input
                type="date"
                className={INPUT_CLS}
                value={approveDate}
                onChange={(e) => setApproveDate(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap justify-between gap-2 pt-2">
              <button
                type="button"
                disabled={isPending}
                onClick={() => {
                  submitReject(approveTarget);
                  setApproveTarget(null);
                }}
                className={[
                  'rounded-xl border border-amber-400/60 px-3 py-2 text-xs',
                  'text-amber-200 hover:bg-amber-500/15',
                ].join(' ')}
              >
                ไม่อนุมัติ
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setApproveTarget(null)}
                  className="rounded-xl border border-white/20 px-4 py-2 text-xs text-white"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={submitApprove}
                  className="rounded-xl px-4 py-2 text-xs font-semibold shadow disabled:opacity-60"
                  style={{ backgroundColor: theme.btnPrimary, color: btnText }}
                >
                  {isPending ? 'กำลังบันทึก...' : 'ยืนยันอนุมัติ'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Member & Beneficiaries Modal */}
      {editTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div
            className={[
              'flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl',
              'border border-[var(--assoc-border,#98FB98)]/60 bg-[var(--assoc-modal,#002B49)]',
            ].join(' ')}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between gap-3 border-b border-white/15 p-5">
              <div>
                <h2 className="text-base font-bold text-white">
                  {`${editTarget.prefix ?? ''}${editTarget.first_name} ${editTarget.last_name}`.trim()}
                </h2>
                <p className="text-xs text-slate-300">
                  เลขสมาชิก: {editTarget.member_no || 'ยังไม่ออกเลข'} • บัตร ปชช.:{' '}
                  <span className="font-mono">
                    {revealFullId && sensitiveIdMap[editTarget.id]
                      ? sensitiveIdMap[editTarget.id]
                      : editTarget.national_id_masked || '-'}
                  </span>
                  {sensitiveIdMap[editTarget.id] && (
                    <button
                      type="button"
                      onClick={() => setRevealFullId((v) => !v)}
                      className="ml-2 text-cyan-300 underline"
                    >
                      {revealFullId ? 'ซ่อน' : 'แสดงเลขเต็ม (PDPA)'}
                    </button>
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="rounded-lg border border-white/15 p-1.5 text-slate-300 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Tabs */}
            <div className="flex gap-2 border-b border-white/10 px-5 pt-3">
              {[
                ['profile', 'ข้อมูลสมาชิก'],
                ['beneficiaries', 'ผู้รับประโยชน์ 1–2'],
              ].map(([key, label]) => {
                const active = editTab === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setEditTab(key as 'profile' | 'beneficiaries')}
                    className={`rounded-t-lg border-b-2 px-4 py-2 text-xs font-semibold transition ${active
                      ? 'border-[var(--assoc-border,#98FB98)] text-white'
                      : 'border-transparent text-slate-400 hover:text-white'
                      }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-5">
              {editTab === 'profile' ? (
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-6">
                  <div className="sm:col-span-2">
                    <label className={LABEL_CLS}>เลขที่สมาชิก</label>
                    <input
                      disabled={!canEditData}
                      className={`${INPUT_CLS} font-mono`}
                      value={memberForm.memberNo}
                      onChange={(e) =>
                        setMemberForm({ ...memberForm, memberNo: e.target.value })
                      }
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={LABEL_CLS}>สถานะสมาชิก</label>
                    <select
                      disabled={!canEditData}
                      className={INPUT_CLS}
                      value={memberForm.status}
                      onChange={(e) =>
                        setMemberForm({
                          ...memberForm,
                          status: e.target.value as MemberStatus,
                        })
                      }
                    >
                      {(Object.keys(MEMBER_STATUS_META) as MemberStatus[]).map((st) => (
                        <option key={st} value={st} className="bg-[#0a1128] text-white">
                          {MEMBER_STATUS_META[st].label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className={LABEL_CLS}>วันที่สมัคร</label>
                    <input
                      type="date"
                      disabled={!canEditData}
                      className={INPUT_CLS}
                      value={memberForm.joinedDate}
                      onChange={(e) =>
                        setMemberForm({ ...memberForm, joinedDate: e.target.value })
                      }
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className={LABEL_CLS}>คำนำหน้า / ยศ</label>
                    <input
                      disabled={!canEditData}
                      className={INPUT_CLS}
                      value={memberForm.prefix}
                      onChange={(e) =>
                        setMemberForm({ ...memberForm, prefix: e.target.value })
                      }
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={LABEL_CLS}>ชื่อ *</label>
                    <input
                      disabled={!canEditData}
                      className={INPUT_CLS}
                      value={memberForm.firstName}
                      onChange={(e) =>
                        setMemberForm({ ...memberForm, firstName: e.target.value })
                      }
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={LABEL_CLS}>นามสกุล *</label>
                    <input
                      disabled={!canEditData}
                      className={INPUT_CLS}
                      value={memberForm.lastName}
                      onChange={(e) =>
                        setMemberForm({ ...memberForm, lastName: e.target.value })
                      }
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className={LABEL_CLS}>
                      วันเกิด{' '}
                      {calcAgeYears(memberForm.birthDate) !== null
                        ? `(อายุ ${calcAgeYears(memberForm.birthDate)} ปี)`
                        : ''}
                    </label>
                    <input
                      type="date"
                      disabled={!canEditData}
                      className={INPUT_CLS}
                      value={memberForm.birthDate}
                      onChange={(e) =>
                        setMemberForm({ ...memberForm, birthDate: e.target.value })
                      }
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={LABEL_CLS}>โทรศัพท์</label>
                    <input
                      disabled={!canEditData}
                      className={INPUT_CLS}
                      value={memberForm.phone}
                      onChange={(e) =>
                        setMemberForm({ ...memberForm, phone: e.target.value })
                      }
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={LABEL_CLS}>อีเมล</label>
                    <input
                      type="email"
                      disabled={!canEditData}
                      className={INPUT_CLS}
                      value={memberForm.email}
                      onChange={(e) =>
                        setMemberForm({ ...memberForm, email: e.target.value })
                      }
                    />
                  </div>

                  <div className="sm:col-span-6">
                    <label className={LABEL_CLS}>บ้านเลขที่ / หมู่ / ถนน</label>
                    <input
                      disabled={!canEditData}
                      className={INPUT_CLS}
                      value={memberForm.addressLine}
                      onChange={(e) =>
                        setMemberForm({ ...memberForm, addressLine: e.target.value })
                      }
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={LABEL_CLS}>ตำบล / แขวง</label>
                    <input
                      disabled={!canEditData}
                      className={INPUT_CLS}
                      value={memberForm.subdistrict}
                      onChange={(e) =>
                        setMemberForm({ ...memberForm, subdistrict: e.target.value })
                      }
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={LABEL_CLS}>อำเภอ / เขต</label>
                    <input
                      disabled={!canEditData}
                      className={INPUT_CLS}
                      value={memberForm.district}
                      onChange={(e) =>
                        setMemberForm({ ...memberForm, district: e.target.value })
                      }
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <label className={LABEL_CLS}>จังหวัด</label>
                    <input
                      disabled={!canEditData}
                      className={INPUT_CLS}
                      value={memberForm.province}
                      onChange={(e) =>
                        setMemberForm({ ...memberForm, province: e.target.value })
                      }
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <label className={LABEL_CLS}>รหัสไปรษณีย์</label>
                    <input
                      disabled={!canEditData}
                      maxLength={5}
                      className={INPUT_CLS}
                      value={memberForm.postalCode}
                      onChange={(e) =>
                        setMemberForm({
                          ...memberForm,
                          postalCode: e.target.value.replace(/\D/g, ''),
                        })
                      }
                    />
                  </div>
                  <div className="sm:col-span-6">
                    <label className={LABEL_CLS}>หมายเหตุ / ข้อมูลเพิ่มเติม</label>
                    <textarea
                      rows={2}
                      disabled={!canEditData}
                      className={TEXTAREA_CLS}
                      value={memberForm.note}
                      onChange={(e) =>
                        setMemberForm({ ...memberForm, note: e.target.value })
                      }
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="flex items-start gap-2 rounded-xl border border-cyan-300/40 bg-cyan-500/10 p-3 text-xs text-cyan-100">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#98FB98]" />
                    <span>
                      กฎการรับสิทธิ์: รายที่ 2 เป็นผู้สำรองสิทธิ์ และระบบจะเลื่อนขึ้นมาเป็นผู้มีสิทธิ์โดยอัตโนมัติ
                      เฉพาะเมื่อติ๊กสถานะ <strong>&ldquo;เสียชีวิตแล้ว&rdquo;</strong> ที่รายที่ 1 เท่านั้น
                    </span>
                  </div>

                  {(
                    [
                      {
                        label: 'ผู้รับประโยชน์รายที่ 1 (ผู้รับสิทธิ์หลัก)',
                        state: b1Form,
                        setState: setB1Form,
                        borderCls: 'border-[#98FB98]/50',
                        titleCls: 'text-[#98FB98]',
                      },
                      {
                        label: 'ผู้รับประโยชน์รายที่ 2 (สำรองสิทธิ์)',
                        state: b2Form,
                        setState: setB2Form,
                        borderCls: 'border-amber-400/50',
                        titleCls: 'text-amber-200',
                      },
                    ] as const
                  ).map((slot) => (
                    <div
                      key={slot.label}
                      className={`space-y-3 rounded-xl border p-4 bg-[#0B1528]/60 ${slot.borderCls}`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className={`text-sm font-semibold ${slot.titleCls}`}>
                          {slot.label}
                        </p>
                        <label className="flex cursor-pointer items-center gap-2 text-xs text-amber-200">
                          <input
                            type="checkbox"
                            disabled={!canEditData}
                            checked={slot.state.isDeceased}
                            onChange={(e) =>
                              slot.setState({
                                ...slot.state,
                                isDeceased: e.target.checked,
                                deceasedDate: e.target.checked
                                  ? slot.state.deceasedDate
                                  : '',
                              })
                            }
                            className="h-4 w-4 accent-amber-500"
                          />
                          เสียชีวิตแล้ว
                        </label>
                      </div>

                      {slot.state.isDeceased && (
                        <div className="max-w-xs">
                          <label className={LABEL_CLS}>วันที่เสียชีวิต</label>
                          <input
                            type="date"
                            disabled={!canEditData}
                            className={INPUT_CLS}
                            value={slot.state.deceasedDate}
                            onChange={(e) =>
                              slot.setState({
                                ...slot.state,
                                deceasedDate: e.target.value,
                              })
                            }
                          />
                        </div>
                      )}

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className={LABEL_CLS}>ชื่อ - สกุล</label>
                          <input
                            disabled={!canEditData}
                            className={INPUT_CLS}
                            value={slot.state.fullName}
                            onChange={(e) =>
                              slot.setState({ ...slot.state, fullName: e.target.value })
                            }
                          />
                        </div>
                        <div>
                          <label className={LABEL_CLS}>เพศ</label>
                          <select
                            disabled={!canEditData}
                            className={INPUT_CLS}
                            value={slot.state.gender}
                            onChange={(e) =>
                              slot.setState({
                                ...slot.state,
                                gender: e.target.value as GenderCode | '',
                              })
                            }
                          >
                            <option value="" className="bg-[#0a1128] text-white">
                              — ไม่ระบุ —
                            </option>
                            {GENDER_OPTIONS.map((g) => (
                              <option
                                key={g.value}
                                value={g.value}
                                className="bg-[#0a1128] text-white"
                              >
                                {g.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className={LABEL_CLS}>ความเกี่ยวข้องกับสมาชิก</label>
                          <select
                            disabled={!canEditData}
                            className={INPUT_CLS}
                            value={slot.state.relationship}
                            onChange={(e) =>
                              slot.setState({
                                ...slot.state,
                                relationship: e.target.value as RelationshipCode | '',
                              })
                            }
                          >
                            <option value="" className="bg-[#0a1128] text-white">
                              — เลือกความเกี่ยวข้อง —
                            </option>
                            {RELATIONSHIP_OPTIONS.map((r) => (
                              <option
                                key={r.value}
                                value={r.value}
                                className="bg-[#0a1128] text-white"
                              >
                                {r.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        {slot.state.relationship === 'OTHER' && (
                          <div>
                            <label className={LABEL_CLS}>ระบุความเกี่ยวข้อง *</label>
                            <input
                              disabled={!canEditData}
                              className={INPUT_CLS}
                              value={slot.state.relationshipOther}
                              onChange={(e) =>
                                slot.setState({
                                  ...slot.state,
                                  relationshipOther: e.target.value,
                                })
                              }
                            />
                          </div>
                        )}
                        <div>
                          <label className={LABEL_CLS}>หมายเลขโทรศัพท์</label>
                          <input
                            disabled={!canEditData}
                            className={INPUT_CLS}
                            value={slot.state.phone}
                            onChange={(e) =>
                              slot.setState({ ...slot.state, phone: e.target.value })
                            }
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className={LABEL_CLS}>ที่อยู่</label>
                          <textarea
                            rows={2}
                            disabled={!canEditData}
                            className={TEXTAREA_CLS}
                            value={slot.state.addressText}
                            onChange={(e) =>
                              slot.setState({
                                ...slot.state,
                                addressText: e.target.value,
                              })
                            }
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/15 px-5 py-3.5">
              <Link
                href={`/smartassociation/${association.slug}/print/member-welfare/${editTarget.id}`}
                target="_blank"
                className={[
                  'inline-flex items-center gap-1.5 rounded-lg border border-cyan-300/60',
                  'bg-cyan-500/10 px-3 py-2 text-xs text-cyan-200',
                ].join(' ')}
              >
                <Printer className="h-3.5 w-3.5" />
                พิมพ์รายงาน A4 รายบุคคล
              </Link>
              <Link
                href={`/smartassociation/${association.slug}/print/application/${editTarget.id}`}
                target="_blank"
                className="rounded-md border border-white/25 px-2 py-1 text-[11px] font-semibold text-white hover:border-[#98FB98]"
              >
                ใบสมัคร
              </Link>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="rounded-xl border border-white/20 px-4 py-2 text-xs text-white"
                >
                  ปิด
                </button>
                {canEditData && (
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={
                      editTab === 'profile' ? submitProfile : submitBeneficiaries
                    }
                    className={[
                      'inline-flex items-center gap-1.5 rounded-xl px-4 py-2',
                      'text-xs font-semibold shadow disabled:opacity-60',
                    ].join(' ')}
                    style={{ backgroundColor: theme.btnPrimary, color: btnText }}
                  >
                    <Save className="h-3.5 w-3.5" />
                    {isPending
                      ? 'กำลังบันทึก...'
                      : editTab === 'profile'
                        ? 'บันทึกข้อมูลสมาชิก'
                        : 'บันทึกผู้รับประโยชน์'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}