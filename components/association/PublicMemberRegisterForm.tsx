// components/association/PublicMemberRegisterForm.tsx
'use client';
import { ThaiDatePicker } from './ThaiDatePicker';
import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  FileText,
  HeartHandshake,
  PhoneCall,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  submitPublicMemberAction,
  type PublicRegisterInput,
} from '@/app/a/[slug]/register/actions';
import { getReadableTextColor } from '@/lib/association/theme-utils';
import { getBangkokDateISO } from '@/lib/association/finance-math';
import type { LogoBgMode } from '@/lib/association/theme-presets';
import { LogoAvatar } from './LogoAvatar';

interface RegisterMeta {
  slug: string;
  name_th: string;
  name_en: string | null;
  logo_url: string | null;
  logo_bg_mode: LogoBgMode;
  entry_fee_label: string;
  dues_label: string;
  annual_dues_rate: number | string;
  tracking_start_year_be: number | null;
  welfare_terms_note: string | null;
  public_reg_open: boolean;
  application_clause_5?: string | null;
  theme: {
    bgPrimary: string;
    bgModal: string;
    borderAccent: string;
    btnPrimary: string;
  };
}

const RELATIONSHIP_OPTIONS = [
  { value: 'WIFE', label: 'ภรรยา' },
  { value: 'HUSBAND', label: 'สามี' },
  { value: 'CHILD', label: 'บุตร' },
  { value: 'FATHER', label: 'บิดา' },
  { value: 'MOTHER', label: 'มารดา' },
  { value: 'OLDER_SIBLING', label: 'พี่' },
  { value: 'YOUNGER_SIBLING', label: 'น้อง' },
  { value: 'OTHER', label: 'อื่นๆ (ระบุ)' },
] as const;

const INPUT_CLS = [
  'h-10 w-full rounded-lg border border-white/20 px-3 text-sm text-white',
  'bg-[var(--assoc-bg,#0a1128)] placeholder:text-slate-400',
  'focus:border-[var(--assoc-border,#98FB98)] focus:outline-none',
].join(' ');

const TEXTAREA_CLS = [
  'w-full rounded-lg border border-white/20 p-3 text-sm text-white',
  'bg-[var(--assoc-bg,#0a1128)] placeholder:text-slate-400',
  'focus:border-[var(--assoc-border,#98FB98)] focus:outline-none',
].join(' ');

const LABEL_CLS = 'mb-1 block text-xs font-medium text-slate-200';

const COPY_BTN_CLS = [
  'inline-flex items-center gap-1 rounded-lg border border-cyan-400/45',
  'bg-cyan-500/10 px-2.5 py-1 text-[11px] font-medium text-cyan-200',
  'transition hover:border-[var(--assoc-border,#98FB98)] hover:text-white',
].join(' ');

function calcAgeYears(birthDateISO: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDateISO)) return null;
  const todayISO = getBangkokDateISO();
  const [by, bm, bd] = birthDateISO.split('-').map(Number);
  const [ty, tm, td] = todayISO.split('-').map(Number);
  let age = ty - by;
  if (tm < bm || (tm === bm && td < bd)) age -= 1;
  return age >= 0 && age <= 130 ? age : null;
}

function getRelationshipLabel(rel: string, other: string): string {
  if (!rel) return '';
  if (rel === 'OTHER') return other.trim();
  return RELATIONSHIP_OPTIONS.find((opt) => opt.value === rel)?.label ?? '';
}

function buildFormattedAddress(parts: {
  addressLine: string;
  subdistrict: string;
  district: string;
  province: string;
  postalCode: string;
}): string {
  const isBkk = /กรุงเทพ|กทม/i.test(parts.province);
  const subLabel = isBkk ? 'แขวง' : 'ต.';
  const distLabel = isBkk ? 'เขต' : 'อ.';
  return [
    parts.addressLine.trim(),
    parts.subdistrict.trim() ? `${subLabel}${parts.subdistrict.trim()}` : '',
    parts.district.trim() ? `${distLabel}${parts.district.trim()}` : '',
    parts.province.trim() ? (isBkk ? parts.province.trim() : `จ.${parts.province.trim()}`) : '',
    parts.postalCode.trim(),
  ]
    .filter(Boolean)
    .join(' ');
}

export function PublicMemberRegisterForm({ meta }: { meta: RegisterMeta }) {
  const todayISO = getBangkokDateISO();
  const btnText = getReadableTextColor(meta.theme.btnPrimary);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [refCode, setRefCode] = useState<string | null>(null);

  const [form, setForm] = useState<PublicRegisterInput>({
    slug: meta.slug,
    prefix: '',
    firstName: '',
    lastName: '',
    positionBeforeRetire: '',
    birthDate: '',
    nationalId: '',
    addressLine: '',
    subdistrict: '',
    district: '',
    province: '',
    postalCode: '',
    currentAddrSameAsId: true,
    currentAddressText: '',
    phone: '',
    email: '',
    joinedDate: todayISO,
    note: '',
    spouseName: '',
    spouseAge: '',
    spousePhone: '',
    spouseAddress: '',
    emergencyContactName: '',
    emergencyContactRelation: '',
    emergencyContactPhone: '',
    emergencyContactAddress: '',
    beneficiary1: {
      fullName: '',
      gender: '',
      nationalId: '',
      relationship: 'WIFE',
      relationshipOther: '',
      phone: '',
      address: '',
    },
    beneficiary2: {
      fullName: '',
      gender: '',
      nationalId: '',
      relationship: '',
      relationshipOther: '',
      phone: '',
      address: '',
    },
    successorName: '',
    successorRelation: '',
    successorPhone: '',
    successorAddress: '',
    witness1Name: '',
    witness2Name: '',
    rulesAccepted: false as unknown as true,
    pdpaConsent: false as unknown as true,
  });

  const currentAge = useMemo(() => calcAgeYears(form.birthDate), [form.birthDate]);
  const annualRate = Number(meta.annual_dues_rate) || 0;

  const clause5Text =
    meta.application_clause_5?.trim() ||
    (meta.slug === 'sisaket-retired-police'
      ? 'ข้าพเจ้าขอสมัครเป็นสมาชิกชมรมตำรวจบำนาญและสมาชิกสหกรณ์ออมทรัพย์ตำรวจศรีสะเกษจำกัดหน่วยบำนาญ'
      : `ข้าพเจ้าขอสมัครเป็นสมาชิก${meta.name_th}`);

  function getApplicantPrimaryAddress(): string {
    if (!form.currentAddrSameAsId && form.currentAddressText.trim()) {
      return form.currentAddressText.trim();
    }
    return buildFormattedAddress({
      addressLine: form.addressLine,
      subdistrict: form.subdistrict,
      district: form.district,
      province: form.province,
      postalCode: form.postalCode,
    });
  }

  function copyEmergencyFromSpouse() {
    if (!form.spouseName.trim()) {
      setError('กรุณากรอกชื่อ–สกุลคู่สมรสในข้อ 6 ก่อนกดคัดลอก');
      return;
    }
    setError(null);
    setForm((prev) => ({
      ...prev,
      emergencyContactName: prev.spouseName,
      emergencyContactRelation: prev.emergencyContactRelation || 'คู่สมรส',
      emergencyContactPhone: prev.spousePhone,
      emergencyContactAddress: prev.spouseAddress || getApplicantPrimaryAddress(),
    }));
  }

  function copySuccessorFromBeneficiary1() {
    if (!form.beneficiary1.fullName.trim()) {
      setError('กรุณากรอกชื่อ–สกุลผู้รับประโยชน์รายที่ 1 (ข้อ 8.1) ก่อนกดคัดลอก');
      return;
    }
    setError(null);
    setForm((prev) => ({
      ...prev,
      successorName: prev.beneficiary1.fullName,
      successorRelation: getRelationshipLabel(
        prev.beneficiary1.relationship,
        prev.beneficiary1.relationshipOther
      ),
      successorPhone: prev.beneficiary1.phone,
      successorAddress: prev.beneficiary1.address || getApplicantPrimaryAddress(),
    }));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (form.nationalId.length !== 13) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(form.birthDate)) {
        setError('กรุณาเลือกวัน เดือน และปี พ.ศ. เกิดให้ครบถ้วน');
        return;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(form.joinedDate)) {
        setError('กรุณาเลือกวัน เดือน และปี พ.ศ. ที่สมัครให้ครบถ้วน');
        return;
      }
      setError('กรุณากรอกเลขประจำตัวประชาชนของผู้สมัครให้ครบ 13 หลัก');
      return;
    }
    if (!form.currentAddrSameAsId && !form.currentAddressText.trim()) {
      setError('กรุณากรอกที่อยู่ปัจจุบัน หรือติ๊กเลือก "เหมือนที่อยู่ตามบัตรประจำตัวประชาชน"');
      return;
    }
    if (form.beneficiary1.nationalId && form.beneficiary1.nationalId.length !== 13) {
      setError('เลขประจำตัวประชาชนของผู้รับประโยชน์รายที่ 1 (ข้อ 8.1) ต้องครบ 13 หลัก หรือเว้นว่างไว้');
      return;
    }
    if (form.beneficiary2.nationalId && form.beneficiary2.nationalId.length !== 13) {
      setError('เลขประจำตัวประชาชนของผู้รับประโยชน์รายที่ 2 (ข้อ 8.2) ต้องครบ 13 หลัก หรือเว้นว่างไว้');
      return;
    }
    if (!form.rulesAccepted) {
      setError('กรุณายืนยันว่าท่านได้อ่านและยอมรับข้อบังคับของสมาคม/ชมรม');
      return;
    }
    if (!form.pdpaConsent) {
      setError('กรุณายืนยันความยินยอมการคุ้มครองข้อมูลส่วนบุคคล (PDPA)');
      return;
    }

    startTransition(async () => {
      const res = await submitPublicMemberAction(form);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setRefCode(res.referenceCode);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  if (refCode) {
    return (
      <section
        className={[
          'mx-auto max-w-2xl rounded-2xl border p-6 text-center shadow-xl sm:p-10',
          'border-[var(--assoc-border,#98FB98)] bg-[var(--assoc-modal,#002B49)]',
        ].join(' ')}
      >
        <CheckCircle2
          className="mx-auto h-12 w-12"
          style={{ color: meta.theme.borderAccent }}
        />
        <h1 className="mt-4 text-2xl font-bold text-white">ส่งใบสมัครสมาชิกเรียบร้อยแล้ว</h1>
        <p className="mt-2 text-sm text-slate-200">
          ข้อมูลของท่านถูกส่งเข้าสู่ระบบของ {meta.name_th} และอยู่ระหว่างรอนายทะเบียนตรวจสอบอนุมัติ
        </p>
        <div
          className={[
            'mx-auto mt-6 max-w-xs rounded-xl border border-white/20',
            'bg-[var(--assoc-bg,#0a1128)] p-4',
          ].join(' ')}
        >
          <p className="text-xs text-slate-300">รหัสอ้างอิงใบสมัคร</p>
          <p
            className="mt-1 font-mono text-2xl font-bold tracking-wider"
            style={{ color: meta.theme.borderAccent }}
          >
            {refCode}
          </p>
        </div>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link
            href={`/a/${meta.slug}`}
            className="rounded-xl px-5 py-2.5 text-sm font-semibold shadow"
            style={{ backgroundColor: meta.theme.btnPrimary, color: btnText }}
          >
            กลับหน้าแรกชมรม/สมาคม
          </Link>
        </div>
      </section>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Header Card */}
      <div
        className={[
          'flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-5',
          'border-[var(--assoc-border,#98FB98)]/50 bg-[var(--assoc-modal,#002B49)]',
        ].join(' ')}
      >
        <div className="flex items-center gap-3.5">
          <LogoAvatar
            src={meta.logo_url}
            alt={meta.name_th}
            mode={meta.logo_bg_mode}
            sizeClass="h-14 w-14"
          />
          <div>
            <h1 className="text-lg font-bold text-white sm:text-xl">
              แบบฟอร์มสมัครสมาชิกออนไลน์
            </h1>
            <p className="text-xs text-slate-300">{meta.name_th}</p>
            {annualRate > 0 && (
              <p className="mt-1 text-xs" style={{ color: meta.theme.borderAccent }}>
                อัตรา{meta.dues_label}:{' '}
                {annualRate.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท/ปี
              </p>
            )}
          </div>
        </div>
        <Link
          href={`/a/${meta.slug}`}
          className={[
            'inline-flex items-center gap-1.5 rounded-lg border border-white/20',
            'px-3 py-1.5 text-xs font-medium text-white',
            'hover:border-[var(--assoc-border,#98FB98)]',
          ].join(' ')}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          กลับหน้าแรก
        </Link>
      </div>

      {!meta.public_reg_open && (
        <div className="rounded-xl border border-amber-400/70 bg-amber-500/15 p-4 text-sm text-amber-200">
          ขณะนี้ปิดรับสมัครสมาชิกออนไลน์ชั่วคราว กรุณาติดต่อเจ้าหน้าที่ของสมาคม/ชมรม
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-amber-400/70 bg-amber-500/15 px-4 py-3 text-sm text-amber-200">
          {error}
        </div>
      )}

      {/* Section 1: Member Info & Addresses (Clauses 1–5) */}
      <section
        className={[
          'space-y-4 rounded-2xl border border-white/15 p-5 sm:p-6',
          'bg-[var(--assoc-modal,#002B49)]/90',
        ].join(' ')}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <UserPlus className="h-5 w-5" style={{ color: meta.theme.borderAccent }} />
            ส่วนที่ 1: ข้อมูลผู้สมัครและที่อยู่ (ข้อ 1–5)
          </h2>
          <span className="text-[11px] text-slate-300">
            รูปถ่าย 1.5 นิ้ว นำมายื่นหรือส่งให้นายทะเบียนหลังสมัครได้ครับ
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-6">
          {/* ข้อ 1 */}
          <div className="sm:col-span-2">
            <label className={LABEL_CLS}>คำนำหน้าชื่อ / ยศ *</label>
            <input
              required
              className={INPUT_CLS}
              value={form.prefix}
              onChange={(e) => setForm((prev) => ({ ...prev, prefix: e.target.value }))}
              placeholder="เช่น พ.ต.อ., ร.ต.อ., พ.ต.ท.หญิง, นาย, นาง"
            />
          </div>
          <div className="sm:col-span-2">
            <label className={LABEL_CLS}>ชื่อ *</label>
            <input
              required
              className={INPUT_CLS}
              value={form.firstName}
              onChange={(e) => setForm((prev) => ({ ...prev, firstName: e.target.value }))}
            />
          </div>
          <div className="sm:col-span-2">
            <label className={LABEL_CLS}>นามสกุล *</label>
            <input
              required
              className={INPUT_CLS}
              value={form.lastName}
              onChange={(e) => setForm((prev) => ({ ...prev, lastName: e.target.value }))}
            />
          </div>

          <div className="sm:col-span-6">
            <label className={LABEL_CLS}>ตำแหน่งก่อนเกษียณอายุราชการ (ข้อ 1)</label>
            <input
              className={INPUT_CLS}
              value={form.positionBeforeRetire}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, positionBeforeRetire: e.target.value }))
              }
              placeholder="เช่น ผกก.สภ.เมืองศรีสะเกษ, รอง สว.(ป.) ฯลฯ"
            />
          </div>

          <div className="sm:col-span-3">
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs font-medium text-slate-200">
                เลขประจำตัวประชาชน 13 หลัก *
              </label>
              <span className="font-mono text-[11px] text-slate-400">
                {form.nationalId.length}/13
              </span>
            </div>
            <input
              required
              inputMode="numeric"
              maxLength={13}
              className={`${INPUT_CLS} font-mono`}
              value={form.nationalId}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  nationalId: e.target.value.replace(/\D/g, ''),
                }))
              }
              placeholder="กรอกตัวเลข 13 หลักติดกัน"
            />
          </div>
          <div className="sm:col-span-3">
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs font-medium text-slate-200">วัน/เดือน/ปี เกิด *</label>
              {currentAge !== null && (
                <span className="text-xs" style={{ color: meta.theme.borderAccent }}>
                  อายุปัจจุบันประมาณ {currentAge} ปี
                </span>
              )}
            </div>
            <ThaiDatePicker
              required
              showAgeInPopup
              maxDateISO={todayISO}
              value={form.birthDate}
              onChange={(iso) => setForm((prev) => ({ ...prev, birthDate: iso }))}
              optionBg={meta.theme.bgPrimary}
              accentColor={meta.theme.borderAccent}
            />
          </div>

          {/* ข้อ 2 */}
          <div className="sm:col-span-3">
            <label className={LABEL_CLS}>หมายเลขโทรศัพท์ (ข้อ 2) *</label>
            <input
              required
              type="tel"
              className={INPUT_CLS}
              value={form.phone}
              onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
              placeholder="08x-xxx-xxxx"
            />
          </div>
          <div className="sm:col-span-3">
            <label className={LABEL_CLS}>อีเมล / Email (ข้อ 2 — ถ้ามี)</label>
            <input
              type="email"
              className={INPUT_CLS}
              value={form.email}
              onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
              placeholder="name@example.com"
            />
          </div>

          {/* ข้อ 3 */}
          <div className="sm:col-span-6 border-t border-white/10 pt-3">
            <p className="text-xs font-semibold" style={{ color: meta.theme.borderAccent }}>
              ข้อ 3. ที่อยู่ตามบัตรประจำตัวประชาชน
            </p>
          </div>
          <div className="sm:col-span-6">
            <label className={LABEL_CLS}>บ้านเลขที่ / หมู่ / ซอย / ถนน *</label>
            <input
              required
              className={INPUT_CLS}
              value={form.addressLine}
              onChange={(e) => setForm((prev) => ({ ...prev, addressLine: e.target.value }))}
            />
          </div>
          <div className="sm:col-span-2">
            <label className={LABEL_CLS}>ตำบล / แขวง *</label>
            <input
              required
              className={INPUT_CLS}
              value={form.subdistrict}
              onChange={(e) => setForm((prev) => ({ ...prev, subdistrict: e.target.value }))}
            />
          </div>
          <div className="sm:col-span-2">
            <label className={LABEL_CLS}>อำเภอ / เขต *</label>
            <input
              required
              className={INPUT_CLS}
              value={form.district}
              onChange={(e) => setForm((prev) => ({ ...prev, district: e.target.value }))}
            />
          </div>
          <div className="sm:col-span-1">
            <label className={LABEL_CLS}>จังหวัด *</label>
            <input
              required
              className={INPUT_CLS}
              value={form.province}
              onChange={(e) => setForm((prev) => ({ ...prev, province: e.target.value }))}
            />
          </div>
          <div className="sm:col-span-1">
            <label className={LABEL_CLS}>รหัสไปรษณีย์ *</label>
            <input
              required
              inputMode="numeric"
              maxLength={5}
              className={`${INPUT_CLS} font-mono`}
              value={form.postalCode}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  postalCode: e.target.value.replace(/\D/g, ''),
                }))
              }
            />
          </div>

          {/* ข้อ 4 */}
          <div className="sm:col-span-6 rounded-xl border border-white/15 bg-[var(--assoc-bg,#0a1128)]/50 p-3.5">
            <p className="mb-2 text-xs font-semibold" style={{ color: meta.theme.borderAccent }}>
              ข้อ 4. ที่อยู่ปัจจุบัน
            </p>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-200 sm:text-sm">
              <input
                type="checkbox"
                checked={form.currentAddrSameAsId}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    currentAddrSameAsId: e.target.checked,
                  }))
                }
                className="h-4 w-4 accent-[#008080]"
              />
              ใช้ที่อยู่ปัจจุบันเหมือนที่อยู่ตามบัตรประจำตัวประชาชน
            </label>
            {!form.currentAddrSameAsId && (
              <div className="mt-3">
                <label className={LABEL_CLS}>ระบุที่อยู่ปัจจุบัน *</label>
                <textarea
                  required
                  rows={2}
                  className={TEXTAREA_CLS}
                  value={form.currentAddressText}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, currentAddressText: e.target.value }))
                  }
                  placeholder="บ้านเลขที่ หมู่ ซอย ถนน ตำบล อำเภอ จังหวัด รหัสไปรษณีย์"
                />
              </div>
            )}
          </div>

          {/* ข้อ 5 */}
          <div className="sm:col-span-6 grid grid-cols-1 gap-4 rounded-xl border border-white/15 bg-[var(--assoc-bg,#0a1128)]/50 p-3.5 sm:grid-cols-6">
            <div className="sm:col-span-3">
              <p className="text-xs font-semibold" style={{ color: meta.theme.borderAccent }}>
                ข้อ 5. ข้อความการสมัคร
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-200">{clause5Text}</p>
            </div>
            <div className="sm:col-span-3">
              <label className={LABEL_CLS}>เมื่อวันที่ (วันที่สมัคร) *</label>
              <ThaiDatePicker
                required
                compact
                value={form.joinedDate}
                onChange={(iso) => setForm((prev) => ({ ...prev, joinedDate: iso }))}
                optionBg={meta.theme.bgPrimary}
                accentColor={meta.theme.borderAccent}
              />
            </div>
          </div>

          <div className="sm:col-span-6">
            <label className={LABEL_CLS}>หมายเหตุ / ข้อมูลเพิ่มเติม (ถ้ามี)</label>
            <textarea
              rows={2}
              className={TEXTAREA_CLS}
              value={form.note}
              onChange={(e) => setForm((prev) => ({ ...prev, note: e.target.value }))}
              placeholder="เช่น หน่วยงานเดิมที่สังกัด หรือข้อมูลที่ควรแจ้งให้นายทะเบียนทราบ"
            />
          </div>
        </div>
      </section>

      {/* Section 2: Spouse & Emergency Contact (Clauses 6–7) */}
      <section
        className={[
          'space-y-5 rounded-2xl border border-white/15 p-5 sm:p-6',
          'bg-[var(--assoc-modal,#002B49)]/90',
        ].join(' ')}
      >
        <h2 className="flex items-center gap-2 text-base font-bold text-white">
          <HeartHandshake className="h-5 w-5" style={{ color: meta.theme.borderAccent }} />
          ส่วนที่ 2: ข้อมูลคู่สมรสและผู้ติดต่อกรณีฉุกเฉิน (ข้อ 6–7)
        </h2>

        {/* ข้อ 6: คู่สมรส */}
        <div className="space-y-3 rounded-xl border border-white/15 bg-[var(--assoc-bg,#0a1128)]/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold" style={{ color: meta.theme.borderAccent }}>
              ข้อ 6. คู่สมรส (ถ้ามี)
            </p>
            <button
              type="button"
              onClick={() =>
                setForm((prev) => ({
                  ...prev,
                  spouseAddress: getApplicantPrimaryAddress(),
                }))
              }
              className={COPY_BTN_CLS}
            >
              <Copy className="h-3 w-3" />
              ใช้ที่อยู่เดียวกับผู้สมัคร
            </button>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-6">
            <div className="sm:col-span-3">
              <label className={LABEL_CLS}>ชื่อ–สกุลคู่สมรส</label>
              <input
                className={INPUT_CLS}
                value={form.spouseName}
                onChange={(e) => setForm((prev) => ({ ...prev, spouseName: e.target.value }))}
              />
            </div>
            <div className="sm:col-span-1">
              <label className={LABEL_CLS}>อายุ (ปี)</label>
              <input
                inputMode="numeric"
                maxLength={3}
                className={`${INPUT_CLS} font-mono`}
                value={form.spouseAge}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    spouseAge: e.target.value.replace(/\D/g, ''),
                  }))
                }
                placeholder="เช่น 62"
              />
            </div>
            <div className="sm:col-span-2">
              <label className={LABEL_CLS}>หมายเลขโทรศัพท์คู่สมรส</label>
              <input
                type="tel"
                className={INPUT_CLS}
                value={form.spousePhone}
                onChange={(e) => setForm((prev) => ({ ...prev, spousePhone: e.target.value }))}
                placeholder="08x-xxx-xxxx"
              />
            </div>
            <div className="sm:col-span-6">
              <label className={LABEL_CLS}>ที่อยู่คู่สมรส</label>
              <textarea
                rows={2}
                className={TEXTAREA_CLS}
                value={form.spouseAddress}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, spouseAddress: e.target.value }))
                }
              />
            </div>
          </div>
        </div>

        {/* ข้อ 7: บุคคลติดต่อกรณีฉุกเฉิน */}
        <div className="space-y-3 rounded-xl border border-cyan-400/35 bg-[var(--assoc-bg,#0a1128)]/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-cyan-200">
              <PhoneCall className="h-4 w-4" />
              ข้อ 7. บุคคลที่สามารถติดต่อได้กรณีฉุกเฉิน
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={copyEmergencyFromSpouse}
                className={COPY_BTN_CLS}
              >
                <Copy className="h-3 w-3" />
                คัดลอกจากคู่สมรส (ข้อ 6)
              </button>
              <button
                type="button"
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    emergencyContactAddress: getApplicantPrimaryAddress(),
                  }))
                }
                className={COPY_BTN_CLS}
              >
                <Copy className="h-3 w-3" />
                ใช้ที่อยู่เดียวกับผู้สมัคร
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-6">
            <div className="sm:col-span-2">
              <label className={LABEL_CLS}>ชื่อ–สกุล</label>
              <input
                className={INPUT_CLS}
                value={form.emergencyContactName}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, emergencyContactName: e.target.value }))
                }
              />
            </div>
            <div className="sm:col-span-2">
              <label className={LABEL_CLS}>ความเกี่ยวข้อง</label>
              <input
                className={INPUT_CLS}
                value={form.emergencyContactRelation}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    emergencyContactRelation: e.target.value,
                  }))
                }
                placeholder="เช่น คู่สมรส, บุตร, น้องชาย"
              />
            </div>
            <div className="sm:col-span-2">
              <label className={LABEL_CLS}>หมายเลขโทรศัพท์</label>
              <input
                type="tel"
                className={INPUT_CLS}
                value={form.emergencyContactPhone}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, emergencyContactPhone: e.target.value }))
                }
                placeholder="08x-xxx-xxxx"
              />
            </div>
            <div className="sm:col-span-6">
              <label className={LABEL_CLS}>ที่อยู่ผู้ติดต่อกรณีฉุกเฉิน</label>
              <textarea
                rows={2}
                className={TEXTAREA_CLS}
                value={form.emergencyContactAddress}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    emergencyContactAddress: e.target.value,
                  }))
                }
              />
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Beneficiaries & Successor (Clauses 8.1, 8.2 & 9) */}
      <section
        className={[
          'space-y-5 rounded-2xl border border-white/15 p-5 sm:p-6',
          'bg-[var(--assoc-modal,#002B49)]/90',
        ].join(' ')}
      >
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <Users className="h-5 w-5" style={{ color: meta.theme.borderAccent }} />
            ส่วนที่ 3: ผู้รับประโยชน์ (ข้อ 8) และผู้สมัครสมาชิกแทน (ข้อ 9)
          </h2>
          <p className="mt-1 text-xs text-slate-300">
            เลขบัตรประชาชน 13 หลักของผู้รับประโยชน์จะถูกแยกเก็บอย่างจำกัดสิทธิ์ตามหลัก PDPA
            และรายที่ 2 จะได้รับสิทธิ์เฉพาะเมื่อรายที่ 1 เสียชีวิตแล้วเท่านั้น
          </p>
        </div>

        {/* ข้อ 8.1 Beneficiary 1 */}
        <div
          className={[
            'space-y-4 rounded-xl border p-4',
            'border-[var(--assoc-border,#98FB98)]/50 bg-[var(--assoc-bg,#0a1128)]/60',
          ].join(' ')}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold" style={{ color: meta.theme.borderAccent }}>
              ข้อ 8.1 ผู้รับประโยชน์รายที่ 1 (ผู้รับสิทธิ์หลัก) *
            </p>
            <button
              type="button"
              onClick={() =>
                setForm((prev) => ({
                  ...prev,
                  beneficiary1: {
                    ...prev.beneficiary1,
                    address: getApplicantPrimaryAddress(),
                  },
                }))
              }
              className={COPY_BTN_CLS}
            >
              <Copy className="h-3 w-3" />
              ใช้ที่อยู่เดียวกับผู้สมัคร
            </button>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className={LABEL_CLS}>ชื่อ - สกุล *</label>
              <input
                required
                className={INPUT_CLS}
                value={form.beneficiary1.fullName}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    beneficiary1: { ...prev.beneficiary1, fullName: e.target.value },
                  }))
                }
              />
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-medium text-slate-200">
                  เลขประจำตัวประชาชน 13 หลัก
                </label>
                {form.beneficiary1.nationalId && (
                  <span className="font-mono text-[11px] text-slate-400">
                    {form.beneficiary1.nationalId.length}/13
                  </span>
                )}
              </div>
              <input
                inputMode="numeric"
                maxLength={13}
                className={`${INPUT_CLS} font-mono`}
                value={form.beneficiary1.nationalId}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    beneficiary1: {
                      ...prev.beneficiary1,
                      nationalId: e.target.value.replace(/\D/g, ''),
                    },
                  }))
                }
                placeholder="ตัวเลข 13 หลักติดกัน (ถ้าทราบ)"
              />
            </div>
            <div>
              <label className={LABEL_CLS}>เพศ</label>
              <select
                className={INPUT_CLS}
                value={form.beneficiary1.gender}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    beneficiary1: {
                      ...prev.beneficiary1,
                      gender: e.target.value as 'MALE' | 'FEMALE' | 'OTHER' | '',
                    },
                  }))
                }
              >
                <option value="" className="bg-[#0a1128] text-white">
                  — ไม่ระบุ —
                </option>
                <option value="MALE" className="bg-[#0a1128] text-white">
                  ชาย
                </option>
                <option value="FEMALE" className="bg-[#0a1128] text-white">
                  หญิง
                </option>
                <option value="OTHER" className="bg-[#0a1128] text-white">
                  อื่นๆ
                </option>
              </select>
            </div>
            <div>
              <label className={LABEL_CLS}>ความเกี่ยวข้องกับสมาชิก *</label>
              <select
                required
                className={INPUT_CLS}
                value={form.beneficiary1.relationship}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    beneficiary1: {
                      ...prev.beneficiary1,
                      relationship:
                        e.target.value as PublicRegisterInput['beneficiary1']['relationship'],
                    },
                  }))
                }
              >
                {RELATIONSHIP_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value} className="bg-[#0a1128] text-white">
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            {form.beneficiary1.relationship === 'OTHER' && (
              <div>
                <label className={LABEL_CLS}>โปรดระบุความเกี่ยวข้อง *</label>
                <input
                  required
                  className={INPUT_CLS}
                  value={form.beneficiary1.relationshipOther}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      beneficiary1: {
                        ...prev.beneficiary1,
                        relationshipOther: e.target.value,
                      },
                    }))
                  }
                />
              </div>
            )}
            <div>
              <label className={LABEL_CLS}>หมายเลขโทรศัพท์</label>
              <input
                type="tel"
                className={INPUT_CLS}
                value={form.beneficiary1.phone}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    beneficiary1: { ...prev.beneficiary1, phone: e.target.value },
                  }))
                }
              />
            </div>
            <div className="sm:col-span-2">
              <label className={LABEL_CLS}>ที่อยู่ผู้รับประโยชน์รายที่ 1</label>
              <textarea
                rows={2}
                className={TEXTAREA_CLS}
                value={form.beneficiary1.address}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    beneficiary1: { ...prev.beneficiary1, address: e.target.value },
                  }))
                }
              />
            </div>
          </div>
        </div>

        {/* ข้อ 8.2 Beneficiary 2 */}
        <div
          className={[
            'space-y-4 rounded-xl border border-amber-400/40 p-4',
            'bg-[var(--assoc-bg,#0a1128)]/60',
          ].join(' ')}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold text-amber-200">
                ข้อ 8.2 ผู้รับประโยชน์รายที่ 2 (สำรองสิทธิ์)
              </p>
              <span className="rounded-full border border-amber-300/50 px-2.5 py-0.5 text-[11px] text-amber-200">
                กรณีรายที่ 1 เสียชีวิตลงก่อน
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                setForm((prev) => ({
                  ...prev,
                  beneficiary2: {
                    ...prev.beneficiary2,
                    address: getApplicantPrimaryAddress(),
                  },
                }))
              }
              className={COPY_BTN_CLS}
            >
              <Copy className="h-3 w-3" />
              ใช้ที่อยู่เดียวกับผู้สมัคร
            </button>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className={LABEL_CLS}>ชื่อ - สกุล (แนะนำให้ระบุ)</label>
              <input
                className={INPUT_CLS}
                value={form.beneficiary2.fullName}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    beneficiary2: { ...prev.beneficiary2, fullName: e.target.value },
                  }))
                }
              />
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-medium text-slate-200">
                  เลขประจำตัวประชาชน 13 หลัก
                </label>
                {form.beneficiary2.nationalId && (
                  <span className="font-mono text-[11px] text-slate-400">
                    {form.beneficiary2.nationalId.length}/13
                  </span>
                )}
              </div>
              <input
                inputMode="numeric"
                maxLength={13}
                className={`${INPUT_CLS} font-mono`}
                value={form.beneficiary2.nationalId}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    beneficiary2: {
                      ...prev.beneficiary2,
                      nationalId: e.target.value.replace(/\D/g, ''),
                    },
                  }))
                }
                placeholder="ตัวเลข 13 หลักติดกัน (ถ้าทราบ)"
              />
            </div>
            <div>
              <label className={LABEL_CLS}>เพศ</label>
              <select
                className={INPUT_CLS}
                value={form.beneficiary2.gender}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    beneficiary2: {
                      ...prev.beneficiary2,
                      gender: e.target.value as 'MALE' | 'FEMALE' | 'OTHER' | '',
                    },
                  }))
                }
              >
                <option value="" className="bg-[#0a1128] text-white">
                  — ไม่ระบุ —
                </option>
                <option value="MALE" className="bg-[#0a1128] text-white">
                  ชาย
                </option>
                <option value="FEMALE" className="bg-[#0a1128] text-white">
                  หญิง
                </option>
                <option value="OTHER" className="bg-[#0a1128] text-white">
                  อื่นๆ
                </option>
              </select>
            </div>
            <div>
              <label className={LABEL_CLS}>ความเกี่ยวข้องกับสมาชิก</label>
              <select
                className={INPUT_CLS}
                value={form.beneficiary2.relationship}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    beneficiary2: {
                      ...prev.beneficiary2,
                      relationship:
                        e.target.value as PublicRegisterInput['beneficiary2']['relationship'],
                    },
                  }))
                }
              >
                <option value="" className="bg-[#0a1128] text-white">
                  — เลือกความเกี่ยวข้อง —
                </option>
                {RELATIONSHIP_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value} className="bg-[#0a1128] text-white">
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            {form.beneficiary2.relationship === 'OTHER' && (
              <div>
                <label className={LABEL_CLS}>โปรดระบุความเกี่ยวข้อง *</label>
                <input
                  required
                  className={INPUT_CLS}
                  value={form.beneficiary2.relationshipOther}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      beneficiary2: {
                        ...prev.beneficiary2,
                        relationshipOther: e.target.value,
                      },
                    }))
                  }
                />
              </div>
            )}
            <div>
              <label className={LABEL_CLS}>หมายเลขโทรศัพท์</label>
              <input
                type="tel"
                className={INPUT_CLS}
                value={form.beneficiary2.phone}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    beneficiary2: { ...prev.beneficiary2, phone: e.target.value },
                  }))
                }
              />
            </div>
            <div className="sm:col-span-2">
              <label className={LABEL_CLS}>ที่อยู่ผู้รับประโยชน์รายที่ 2</label>
              <textarea
                rows={2}
                className={TEXTAREA_CLS}
                value={form.beneficiary2.address}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    beneficiary2: { ...prev.beneficiary2, address: e.target.value },
                  }))
                }
              />
            </div>
          </div>
        </div>

        {/* ข้อ 9: ผู้ยินดีให้สมัครสมาชิกแทนเมื่อเสียชีวิต */}
        <div className="space-y-3 rounded-xl border border-cyan-400/35 bg-[var(--assoc-bg,#0a1128)]/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-cyan-200">
                ข้อ 9. หากข้าพเจ้าเสียชีวิตแล้ว ข้าพเจ้ายินดีให้บุคคลต่อไปนี้สมัครเป็นสมาชิกแทน
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                ระบุชื่อบุคคลที่ยินดีให้สมัครเป็นสมาชิก{meta.name_th}ต่อไป
              </p>
            </div>
            <button
              type="button"
              onClick={copySuccessorFromBeneficiary1}
              className={COPY_BTN_CLS}
            >
              <Copy className="h-3 w-3" />
              คัดลอกจากข้อ 8.1
            </button>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-6">
            <div className="sm:col-span-2">
              <label className={LABEL_CLS}>ชื่อ–สกุล</label>
              <input
                className={INPUT_CLS}
                value={form.successorName}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, successorName: e.target.value }))
                }
              />
            </div>
            <div className="sm:col-span-2">
              <label className={LABEL_CLS}>เกี่ยวข้องเป็น</label>
              <input
                className={INPUT_CLS}
                value={form.successorRelation}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, successorRelation: e.target.value }))
                }
                placeholder="เช่น ภรรยา, บุตร"
              />
            </div>
            <div className="sm:col-span-2">
              <label className={LABEL_CLS}>หมายเลขโทรศัพท์</label>
              <input
                type="tel"
                className={INPUT_CLS}
                value={form.successorPhone}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, successorPhone: e.target.value }))
                }
              />
            </div>
            <div className="sm:col-span-6">
              <label className={LABEL_CLS}>ที่อยู่</label>
              <textarea
                rows={2}
                className={TEXTAREA_CLS}
                value={form.successorAddress}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, successorAddress: e.target.value }))
                }
              />
            </div>
          </div>
        </div>
      </section>

      {/* Section 4: Witnesses (Optional), Rules Acceptance & PDPA */}
      <section
        className={[
          'space-y-4 rounded-2xl border border-white/15 p-5 sm:p-6',
          'bg-[var(--assoc-modal,#002B49)]/90',
        ].join(' ')}
      >
        <div className="space-y-3 rounded-xl border border-white/10 bg-[var(--assoc-bg,#0a1128)]/45 p-4">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
            <FileText className="h-4 w-4" style={{ color: meta.theme.borderAccent }} />
            ชื่อพยานสำหรับพิมพ์ลงใบสมัคร A4 (ไม่บังคับ — เว้นว่างไว้เขียนตอนลงนามได้)
          </p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className={LABEL_CLS}>ชื่อ–สกุลพยานคนที่ 1</label>
              <input
                className={INPUT_CLS}
                value={form.witness1Name}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, witness1Name: e.target.value }))
                }
              />
            </div>
            <div>
              <label className={LABEL_CLS}>ชื่อ–สกุลพยานคนที่ 2</label>
              <input
                className={INPUT_CLS}
                value={form.witness2Name}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, witness2Name: e.target.value }))
                }
              />
            </div>
          </div>
        </div>

        <label className="flex cursor-pointer items-start gap-3 text-xs leading-relaxed text-slate-200 sm:text-sm">
          <input
            type="checkbox"
            checked={Boolean(form.rulesAccepted)}
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                rulesAccepted: e.target.checked as unknown as true,
              }))
            }
            className="mt-1 h-4 w-4 shrink-0 accent-[#008080]"
          />
          <span>
            ข้าพเจ้าได้อ่านและเข้าใจข้อบังคับของ {meta.name_th} แล้ว
            โดยยินยอมปฏิบัติตามทุกประการ
          </span>
        </label>

        <label className="flex cursor-pointer items-start gap-3 text-xs leading-relaxed text-slate-200 sm:text-sm">
          <input
            type="checkbox"
            checked={Boolean(form.pdpaConsent)}
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                pdpaConsent: e.target.checked as unknown as true,
              }))
            }
            className="mt-1 h-4 w-4 shrink-0 accent-[#008080]"
          />
          <span>
            <ShieldCheck
              className="mr-1 inline h-4 w-4"
              style={{ color: meta.theme.borderAccent }}
            />
            ข้าพเจ้ารับรองว่าข้อมูลทั้งหมดเป็นความจริง และยินยอมให้ {meta.name_th} เก็บรวบรวมและใช้ข้อมูลส่วนบุคคลรวมถึงข้อมูลผู้รับประโยชน์เพื่อการบริหารงานทะเบียนสมาชิกและสวัสดิการตามข้อบังคับ (PDPA)
          </span>
        </label>

        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={isPending || !meta.public_reg_open}
            className={[
              'inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm',
              'font-semibold shadow hover:brightness-110 disabled:opacity-50',
            ].join(' ')}
            style={{ backgroundColor: meta.theme.btnPrimary, color: btnText }}
          >
            <UserPlus className="h-4 w-4" />
            {isPending ? 'กำลังส่งใบสมัคร...' : 'ยืนยันส่งใบสมัครสมาชิก'}
          </button>
        </div>
      </section>
    </form>
  );
}