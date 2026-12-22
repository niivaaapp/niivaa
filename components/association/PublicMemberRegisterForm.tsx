// components/association/PublicMemberRegisterForm.tsx
'use client';

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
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

function calcAgeYears(birthDateISO: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDateISO)) return null;
  const todayISO = getBangkokDateISO();
  const [by, bm, bd] = birthDateISO.split('-').map(Number);
  const [ty, tm, td] = todayISO.split('-').map(Number);
  let age = ty - by;
  if (tm < bm || (tm === bm && td < bd)) age -= 1;
  return age >= 0 && age <= 130 ? age : null;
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
    birthDate: '',
    nationalId: '',
    addressLine: '',
    subdistrict: '',
    district: '',
    province: '',
    postalCode: '',
    phone: '',
    email: '',
    joinedDate: todayISO,
    note: '',
    beneficiary1: {
      fullName: '',
      gender: '',
      relationship: 'WIFE',
      relationshipOther: '',
      phone: '',
      address: '',
    },
    beneficiary2: {
      fullName: '',
      gender: '',
      relationship: '',
      relationshipOther: '',
      phone: '',
      address: '',
    },
    pdpaConsent: false as unknown as true,
  });

  const currentAge = useMemo(() => calcAgeYears(form.birthDate), [form.birthDate]);
  const annualRate = Number(meta.annual_dues_rate) || 0;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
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
                อัตรา{meta.dues_label}: {annualRate.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท/ปี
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

      {/* Section 1: Member Info */}
      <section
        className={[
          'space-y-4 rounded-2xl border border-white/15 p-5 sm:p-6',
          'bg-[var(--assoc-modal,#002B49)]/90',
        ].join(' ')}
      >
        <h2 className="flex items-center gap-2 text-base font-bold text-white">
          <UserPlus className="h-5 w-5" style={{ color: meta.theme.borderAccent }} />
          ส่วนที่ 1: ข้อมูลผู้สมัครสมาชิก
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-6">
          <div className="sm:col-span-2">
            <label className={LABEL_CLS}>คำนำหน้าชื่อ / ยศ *</label>
            <input
              required
              className={INPUT_CLS}
              value={form.prefix}
              onChange={(e) => setForm({ ...form, prefix: e.target.value })}
              placeholder="เช่น พ.ต.อ., ร.ต.อ., นาย, นาง"
            />
          </div>
          <div className="sm:col-span-2">
            <label className={LABEL_CLS}>ชื่อ *</label>
            <input
              required
              className={INPUT_CLS}
              value={form.firstName}
              onChange={(e) => setForm({ ...form, firstName: e.target.value })}
            />
          </div>
          <div className="sm:col-span-2">
            <label className={LABEL_CLS}>นามสกุล *</label>
            <input
              required
              className={INPUT_CLS}
              value={form.lastName}
              onChange={(e) => setForm({ ...form, lastName: e.target.value })}
            />
          </div>

          <div className="sm:col-span-3">
            <label className={LABEL_CLS}>เลขประจำตัวประชาชน 13 หลัก *</label>
            <input
              required
              inputMode="numeric"
              maxLength={13}
              className={`${INPUT_CLS} font-mono`}
              value={form.nationalId}
              onChange={(e) =>
                setForm({ ...form, nationalId: e.target.value.replace(/\D/g, '') })
              }
              placeholder="กรอกตัวเลข 13 หลักติดกัน"
            />
          </div>
          <div className="sm:col-span-3">
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs font-medium text-slate-200">วันเกิด *</label>
              {currentAge !== null && (
                <span className="text-xs" style={{ color: meta.theme.borderAccent }}>
                  อายุปัจจุบันประมาณ {currentAge} ปี
                </span>
              )}
            </div>
            <input
              type="date"
              required
              max={todayISO}
              className={INPUT_CLS}
              value={form.birthDate}
              onChange={(e) => setForm({ ...form, birthDate: e.target.value })}
            />
          </div>

          <div className="sm:col-span-6">
            <label className={LABEL_CLS}>ที่อยู่ (บ้านเลขที่ / หมู่ / ซอย / ถนน) *</label>
            <input
              required
              className={INPUT_CLS}
              value={form.addressLine}
              onChange={(e) => setForm({ ...form, addressLine: e.target.value })}
            />
          </div>
          <div className="sm:col-span-2">
            <label className={LABEL_CLS}>ตำบล / แขวง *</label>
            <input
              required
              className={INPUT_CLS}
              value={form.subdistrict}
              onChange={(e) => setForm({ ...form, subdistrict: e.target.value })}
            />
          </div>
          <div className="sm:col-span-2">
            <label className={LABEL_CLS}>อำเภอ / เขต *</label>
            <input
              required
              className={INPUT_CLS}
              value={form.district}
              onChange={(e) => setForm({ ...form, district: e.target.value })}
            />
          </div>
          <div className="sm:col-span-1">
            <label className={LABEL_CLS}>จังหวัด *</label>
            <input
              required
              className={INPUT_CLS}
              value={form.province}
              onChange={(e) => setForm({ ...form, province: e.target.value })}
            />
          </div>
          <div className="sm:col-span-1">
            <label className={LABEL_CLS}>รหัสไปรษณีย์ *</label>
            <input
              required
              inputMode="numeric"
              maxLength={5}
              className={INPUT_CLS}
              value={form.postalCode}
              onChange={(e) =>
                setForm({ ...form, postalCode: e.target.value.replace(/\D/g, '') })
              }
            />
          </div>

          <div className="sm:col-span-2">
            <label className={LABEL_CLS}>หมายเลขโทรศัพท์ *</label>
            <input
              required
              type="tel"
              className={INPUT_CLS}
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="08x-xxx-xxxx"
            />
          </div>
          <div className="sm:col-span-2">
            <label className={LABEL_CLS}>อีเมล (ถ้ามี)</label>
            <input
              type="email"
              className={INPUT_CLS}
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>
          <div className="sm:col-span-2">
            <label className={LABEL_CLS}>วันที่สมัครเป็นสมาชิก *</label>
            <input
              type="date"
              required
              className={INPUT_CLS}
              value={form.joinedDate}
              onChange={(e) => setForm({ ...form, joinedDate: e.target.value })}
            />
          </div>

          <div className="sm:col-span-6">
            <label className={LABEL_CLS}>หมายเหตุ / ข้อมูลเพิ่มเติม</label>
            <textarea
              rows={2}
              className={TEXTAREA_CLS}
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              placeholder="เช่น หน่วยงานเดิมที่สังกัดก่อนเกษียณ หรือข้อมูลสุขภาพที่ควรแจ้ง"
            />
          </div>
        </div>
      </section>

      {/* Section 2: Beneficiaries */}
      <section
        className={[
          'space-y-5 rounded-2xl border border-white/15 p-5 sm:p-6',
          'bg-[var(--assoc-modal,#002B49)]/90',
        ].join(' ')}
      >
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <Users className="h-5 w-5" style={{ color: meta.theme.borderAccent }} />
            ส่วนที่ 2: ข้อมูลผู้รับผลประโยชน์สวัสดิการ (2 ลำดับ)
          </h2>
          <p className="mt-1 text-xs text-slate-300">
            เงื่อนไข: ผู้รับประโยชน์รายที่ 2 เป็นผู้สำรองสิทธิ์ และจะได้รับสิทธิ์ต่อเมื่อผู้รับประโยชน์รายที่ 1 เสียชีวิตแล้วเท่านั้น
          </p>
        </div>

        {/* Beneficiary 1 */}
        <div
          className={[
            'space-y-4 rounded-xl border p-4',
            'border-[var(--assoc-border,#98FB98)]/50 bg-[var(--assoc-bg,#0a1128)]/60',
          ].join(' ')}
        >
          <p className="text-sm font-semibold" style={{ color: meta.theme.borderAccent }}>
            ผู้รับประโยชน์รายที่ 1 (ผู้รับสิทธิ์หลัก) *
          </p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className={LABEL_CLS}>ชื่อ - สกุล *</label>
              <input
                required
                className={INPUT_CLS}
                value={form.beneficiary1.fullName}
                onChange={(e) =>
                  setForm({
                    ...form,
                    beneficiary1: { ...form.beneficiary1, fullName: e.target.value },
                  })
                }
              />
            </div>
            <div>
              <label className={LABEL_CLS}>เพศ</label>
              <select
                className={INPUT_CLS}
                value={form.beneficiary1.gender}
                onChange={(e) =>
                  setForm({
                    ...form,
                    beneficiary1: {
                      ...form.beneficiary1,
                      gender: e.target.value as 'MALE' | 'FEMALE' | 'OTHER' | '',
                    },
                  })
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
                  setForm({
                    ...form,
                    beneficiary1: {
                      ...form.beneficiary1,
                      relationship: e.target.value as PublicRegisterInput['beneficiary1']['relationship'],
                    },
                  })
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
                    setForm({
                      ...form,
                      beneficiary1: {
                        ...form.beneficiary1,
                        relationshipOther: e.target.value,
                      },
                    })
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
                  setForm({
                    ...form,
                    beneficiary1: { ...form.beneficiary1, phone: e.target.value },
                  })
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
                  setForm({
                    ...form,
                    beneficiary1: { ...form.beneficiary1, address: e.target.value },
                  })
                }
                placeholder="หากใช้ที่อยู่เดียวกับผู้สมัคร สามารถเว้นว่างหรือพิมพ์ 'ตามที่อยู่สมาชิก'"
              />
            </div>
          </div>
        </div>

        {/* Beneficiary 2 */}
        <div
          className={[
            'space-y-4 rounded-xl border border-amber-400/40 p-4',
            'bg-[var(--assoc-bg,#0a1128)]/60',
          ].join(' ')}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-amber-200">
              ผู้รับประโยชน์รายที่ 2 (สำรองสิทธิ์)
            </p>
            <span className="rounded-full border border-amber-300/50 px-2.5 py-0.5 text-[11px] text-amber-200">
              รับสิทธิ์เฉพาะเมื่อรายที่ 1 เสียชีวิตเท่านั้น
            </span>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className={LABEL_CLS}>ชื่อ - สกุล (แนะนำให้ระบุ)</label>
              <input
                className={INPUT_CLS}
                value={form.beneficiary2.fullName}
                onChange={(e) =>
                  setForm({
                    ...form,
                    beneficiary2: { ...form.beneficiary2, fullName: e.target.value },
                  })
                }
              />
            </div>
            <div>
              <label className={LABEL_CLS}>เพศ</label>
              <select
                className={INPUT_CLS}
                value={form.beneficiary2.gender}
                onChange={(e) =>
                  setForm({
                    ...form,
                    beneficiary2: {
                      ...form.beneficiary2,
                      gender: e.target.value as 'MALE' | 'FEMALE' | 'OTHER' | '',
                    },
                  })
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
                  setForm({
                    ...form,
                    beneficiary2: {
                      ...form.beneficiary2,
                      relationship: e.target.value as PublicRegisterInput['beneficiary2']['relationship'],
                    },
                  })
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
                    setForm({
                      ...form,
                      beneficiary2: {
                        ...form.beneficiary2,
                        relationshipOther: e.target.value,
                      },
                    })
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
                  setForm({
                    ...form,
                    beneficiary2: { ...form.beneficiary2, phone: e.target.value },
                  })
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
                  setForm({
                    ...form,
                    beneficiary2: { ...form.beneficiary2, address: e.target.value },
                  })
                }
              />
            </div>
          </div>
        </div>
      </section>

      {/* PDPA & Submit */}
      <section
        className={[
          'space-y-4 rounded-2xl border border-white/15 p-5',
          'bg-[var(--assoc-modal,#002B49)]/90',
        ].join(' ')}
      >
        <label className="flex cursor-pointer items-start gap-3 text-xs leading-relaxed text-slate-200 sm:text-sm">
          <input
            type="checkbox"
            checked={Boolean(form.pdpaConsent)}
            onChange={(e) =>
              setForm({
                ...form,
                pdpaConsent: e.target.checked as unknown as true,
              })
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

        <div className="flex justify-end">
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