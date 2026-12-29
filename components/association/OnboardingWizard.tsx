// components/association/OnboardingWizard.tsx
'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  Landmark,
  Palette,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import {
  completeOnboardingAction,
  updateOnboardingLogoAction,
  type OnboardingPayload,
} from '@/app/(association)/smartassociation/onboarding/actions';
import {
  ASSOC_TYPE_OPTIONS,
  BANNER_TEMPLATES,
  FUND_PRESETS_BY_TYPE,
  THAI_BANKS,
  THEME_PRESETS,
  sanitizeSlug,
  type AssocType,
  type LogoBgMode,
} from '@/lib/association/theme-presets';
import {
  getReadableTextColor,
  normalizeHexColor,
  type AssociationTheme,
} from '@/lib/association/theme-utils';
import { uploadAssociationAsset } from '@/lib/association/image-compress';
import { formatDigits } from '@/lib/association/finance-math';
import { ThemeColorEditor } from './ThemeColorEditor';
import { LogoAvatar } from './LogoAvatar';

interface InitialAssociation {
  id: string;
  name_th?: string | null;
  name_en?: string | null;
  short_name_th?: string | null;
  slug?: string | null;
  assoc_type?: AssocType | null;
  is_registered_juristic?: boolean | null;
  registration_no?: string | null;
  tax_id?: string | null;
  phone?: string | null;
  email?: string | null;
  address_line?: string | null;
  subdistrict?: string | null;
  district?: string | null;
  province?: string | null;
  postal_code?: string | null;
  line_oa_id?: string | null;
  logo_url?: string | null;
  logo_bg_mode?: LogoBgMode | null;
  fiscal_year_start_month?: number | null;
  default_digit_mode?: 'ARABIC' | 'THAI' | null;
}

export interface InitialThemeConfig extends Partial<AssociationTheme> {
  presetKey?: string | null;
}

const STEPS = [
  { id: 1, label: 'ข้อมูลสมาคม', icon: Building2 },
  { id: 2, label: 'ผู้บริหาร & ติดต่อ', icon: UserCheck },
  { id: 3, label: 'โลโก้ & ธีมสี', icon: Palette },
  { id: 4, label: 'แบนเนอร์แรก', icon: ImageIcon },
  { id: 5, label: 'การเงินตั้งต้น', icon: Landmark },
] as const;

const INPUT_CLS =
  'h-10 w-full rounded-lg border border-white/20 bg-[#0a1128] px-3 text-sm text-white placeholder:text-slate-400 focus:border-cyan-300 focus:outline-none';
const LABEL_CLS = 'mb-1 block text-xs font-medium text-slate-200';
const HEX_RE = /^#[0-9A-Fa-f]{6}$/;
const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function OnboardingWizard({
  initialAssociation,
  initialTheme,
}: {
  initialAssociation: InitialAssociation | null;
  initialTheme?: InitialThemeConfig | null;
}) {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [isPending, startTransition] = useTransition();

  // จัดการไฟล์โลโก้ที่เลือกก่อนมี associationId (แสดงตัวอย่างทันที แล้วค่อยอัปโหลดหลังจบขั้นตอนที่ 5)
  const [pendingLogoFile, setPendingLogoFile] = useState<File | null>(null);
  const [pendingLogoPreview, setPendingLogoPreview] = useState<string>('');
  const [logoNotice, setLogoNotice] = useState<string | null>(null);
  const [createdReadySlug, setCreatedReadySlug] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (pendingLogoPreview) URL.revokeObjectURL(pendingLogoPreview);
    };
  }, [pendingLogoPreview]);

  const defaultPreset = THEME_PRESETS[0];
  const defaultBanner = BANNER_TEMPLATES[0];

  const [form, setForm] = useState<OnboardingPayload>({
    associationId: initialAssociation?.id ?? '',
    assocType: initialAssociation?.assoc_type ?? 'RETIRED',
    isRegisteredJuristic: initialAssociation?.is_registered_juristic ?? true,
    nameTh: initialAssociation?.name_th ?? '',
    nameEn: initialAssociation?.name_en ?? '',
    shortNameTh: initialAssociation?.short_name_th ?? '',
    slug: initialAssociation?.slug ?? '',
    registrationNo: initialAssociation?.registration_no ?? '',
    taxId: initialAssociation?.tax_id ?? '',
    termLabel: 'วาระปี 2569–2571',
    presidentName: '',
    presidentPhone: '',
    presidentEmail: '',
    treasurerName: '',
    secretaryName: '',
    phone: initialAssociation?.phone ?? '',
    email: initialAssociation?.email ?? '',
    addressLine: initialAssociation?.address_line ?? '',
    subdistrict: initialAssociation?.subdistrict ?? '',
    district: initialAssociation?.district ?? '',
    province: initialAssociation?.province ?? '',
    postalCode: initialAssociation?.postal_code ?? '',
    lineOaId: initialAssociation?.line_oa_id ?? '',
    logoUrl: initialAssociation?.logo_url ?? '',
    logoBgMode: initialAssociation?.logo_bg_mode ?? 'WHITE_CIRCLE',
    presetKey: initialTheme?.presetKey || defaultPreset.key,
    bgPrimary: initialTheme?.bgPrimary || defaultPreset.bgPrimary,
    bgModal: initialTheme?.bgModal || defaultPreset.bgModal,
    borderAccent: initialTheme?.borderAccent || defaultPreset.borderAccent,
    btnPrimary: initialTheme?.btnPrimary || defaultPreset.btnPrimary,
    textPrimary: initialTheme?.textPrimary || defaultPreset.textPrimary,
    textModal: initialTheme?.textModal || defaultPreset.textModal,
    bannerMode: 'STUDIO_TEMPLATE',
    bannerTemplateKey: defaultBanner.key,
    bannerTitle: defaultBanner.defaultTitle,
    bannerSubtitle: defaultBanner.defaultSubtitle,
    bannerBadge: defaultBanner.defaultBadge,
    bannerCtaLabel: defaultBanner.defaultCta,
    bannerImageUrl: '',
    bannerOverlayOpacity: 0.45,
    skipFinanceSetup: false,
    fiscalYearStartMonth: initialAssociation?.fiscal_year_start_month === 10 ? 10 : 1,
    defaultDigitMode: initialAssociation?.default_digit_mode ?? 'ARABIC',
    bankCode: 'KTB',
    bankAccountName: '',
    bankAccountNo: '',
    bankBranchName: '',
    promptpayId: '',
    openingCashBalance: 0,
    openingBankBalance: 0,
  });

  const fundPreview = useMemo(() => FUND_PRESETS_BY_TYPE[form.assocType], [form.assocType]);
  const displayedLogoUrl = pendingLogoPreview || form.logoUrl || '';
  const primaryBtnTextColor = getReadableTextColor(form.btnPrimary);

  function update<K extends keyof OnboardingPayload>(key: K, value: OnboardingPayload[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setError(null);
  }

  function clearPendingLogo() {
    setPendingLogoFile(null);
    setPendingLogoPreview('');
    setLogoNotice(null);
  }

  function clearLogo() {
    clearPendingLogo();
    update('logoUrl', '');
  }

  function validateStep(current: number): boolean {
    if (current === 1) {
      if (form.nameTh.trim().length < 3) {
        setError('กรุณากรอกชื่อสมาคมภาษาไทยอย่างน้อย 3 ตัวอักษร');
        return false;
      }
      if (!/^[a-z0-9-]{3,}$/.test(form.slug)) {
        setError('กรุณากรอก URL Slug เป็นภาษาอังกฤษตัวเล็ก ตัวเลข หรือขีดกลาง อย่างน้อย 3 ตัวอักษร');
        return false;
      }
    }
    if (current === 2) {
      if (form.presidentName.trim().length < 2) {
        setError('กรุณาระบุชื่อนายกสมาคม/ประธานชมรม');
        return false;
      }
    }
    if (current === 3) {
      const colorChecks: Array<[string, string]> = [
        ['สีพื้นหลังหลัก', form.bgPrimary],
        ['สีพื้นหลัง Modal / Card', form.bgModal],
        ['สีเส้น / ขอบเน้น', form.borderAccent],
        ['สีปุ่มหลัก', form.btnPrimary],
        ['สีฟ้อนต์หน้าเว็บทั่วไป', form.textPrimary],
        ['สีฟ้อนต์ใน Modal / Card', form.textModal],
      ];
      const bad = colorChecks.find(([, val]) => !HEX_RE.test(val.trim()));
      if (bad) {
        setError(`กรุณากรอกรหัสสี "${bad[0]}" ให้ครบในรูปแบบ #RRGGBB (เช่น #FFFFFF)`);
        return false;
      }
    }
    if (current === 4 && form.bannerTitle.trim().length < 2) {
      setError('กรุณาระบุหัวข้อแบนเนอร์');
      return false;
    }
    setError(null);
    return true;
  }

  async function handleFileUpload(file: File | undefined, kind: 'logo' | 'banner') {
    if (!file) return;
    setError(null);

    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      setError('รองรับเฉพาะไฟล์รูปภาพ PNG, JPG หรือ WebP เท่านั้น');
      return;
    }

    // กรณีสร้างสมาคมใหม่และยังไม่มี associationId
    if (!form.associationId) {
      if (kind === 'logo') {
        const previewUrl = URL.createObjectURL(file);
        setPendingLogoFile(file);
        setPendingLogoPreview(previewUrl);
        update('logoUrl', '');
        setLogoNotice(
          'แสดงตัวอย่างโลโก้แล้ว ระบบจะอัปโหลดขึ้น R2 และบันทึกให้อัตโนมัติเมื่อกดเสร็จสิ้นในขั้นตอนที่ 5'
        );
        return;
      }
      setError(
        'ภาพแบนเนอร์ยังต้องสร้างสมาคมให้เสร็จก่อนอัปโหลดขึ้น R2 (แนะนำใช้ Banner Studio ในขั้นตอนที่ 4 ไปก่อน แล้วอัปโหลดภาพทีหลังในหน้าตั้งค่าได้ครับ)'
      );
      return;
    }

    setUploading(true);
    const res = await uploadAssociationAsset(form.associationId, file, kind);
    setUploading(false);

    if (res.error || !res.url) {
      setError(res.error ?? 'อัปโหลดไฟล์ไม่สำเร็จ');
      return;
    }

    if (kind === 'logo') {
      clearPendingLogo();
      update('logoUrl', res.url);
      setLogoNotice('อัปโหลดโลโก้ขึ้น R2 สำเร็จแล้ว');
    } else {
      update('bannerImageUrl', res.url);
    }
  }

  function handleSubmit(skipFinance: boolean) {
    if (createdReadySlug) {
      router.push('/smartassociation/dashboard');
      router.refresh();
      return;
    }
    if (!validateStep(step)) return;

    // หากมีไฟล์โลโก้ชั่วคราว ให้ส่ง logoUrl เป็นค่าว่างผ่าน Zod ก่อน แล้วค่อยอัปโหลดหลังได้ associationId
    const payload: OnboardingPayload = {
      ...form,
      logoUrl: pendingLogoFile ? '' : (form.logoUrl ?? '').trim(),
      skipFinanceSetup: skipFinance,
    };

    startTransition(async () => {
      const res = await completeOnboardingAction(payload);
      if (!res.ok) {
        setError(res.error);
        return;
      }

      if (pendingLogoFile) {
        setUploading(true);
        const upRes = await uploadAssociationAsset(res.associationId, pendingLogoFile, 'logo');
        setUploading(false);

        if (upRes.error || !upRes.url) {
          setCreatedReadySlug(res.slug);
          setError(
            `สร้างสมาคมเรียบร้อยแล้ว แต่อัปโหลดโลโก้ไม่สำเร็จ: ${
              upRes.error ?? 'ไม่ทราบสาเหตุ'
            } — กดปุ่ม "เข้าสู่แดชบอร์ด" เพื่อไปอัปโหลดโลโก้ภายหลังได้ครับ`
          );
          return;
        }

        const saveLogoRes = await updateOnboardingLogoAction(res.associationId, upRes.url, res.slug);
        if (!saveLogoRes.ok) {
          setCreatedReadySlug(res.slug);
          setError(
            `สร้างสมาคมและอัปโหลดไฟล์แล้ว แต่บันทึกลิงก์โลโก้ไม่สำเร็จ: ${saveLogoRes.error} — กดปุ่ม "เข้าสู่แดชบอร์ด" ได้เลยครับ`
          );
          return;
        }

        clearPendingLogo();
      }

      router.push('/smartassociation/dashboard');
      router.refresh();
    });
  }

  return (
    <div
      className="rounded-2xl border border-[#98FB98]/40 bg-[#002B49]/90 p-5 shadow-2xl sm:p-7"
      style={{ borderColor: `${normalizeHexColor(form.borderAccent, '#98FB98')}80` }}
    >
      {/* Header & Progress */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-white/15 pb-4">
        <div>
          <span className="inline-block rounded-full border border-cyan-300/60 bg-cyan-500/10 px-3 py-0.5 text-xs font-medium text-cyan-200">
            NiiVaa SmartAssociation • Onboarding
          </span>
          <h1 className="mt-2 text-2xl font-bold text-white">ตั้งค่าเริ่มต้นสมาคมของคุณ</h1>
        </div>
        <div className="text-right text-xs text-slate-300">
          ขั้นตอนที่ <span className="font-semibold text-white">{step}</span> / {STEPS.length}
        </div>
      </div>

      {/* Stepper */}
      <div className="mb-7 grid grid-cols-5 gap-2">
        {STEPS.map((s) => {
          const Icon = s.icon;
          const active = s.id === step;
          const done = s.id < step;
          return (
            <button
              key={s.id}
              type="button"
              disabled={Boolean(createdReadySlug)}
              onClick={() =>
                s.id < step
                  ? setStep(s.id)
                  : validateStep(step) && s.id === step + 1 && setStep(s.id)
              }
              className={`flex flex-col items-center gap-1.5 rounded-xl border px-2 py-2.5 text-center transition disabled:cursor-not-allowed disabled:opacity-60 ${
                active
                  ? 'border-[#98FB98] bg-[#0a1128] text-white'
                  : done
                  ? 'border-teal-400/50 bg-[#008080]/20 text-teal-200'
                  : 'border-white/10 bg-[#0B1528]/50 text-slate-400'
              }`}
            >
              {done ? (
                <CheckCircle2 className="h-4 w-4 text-[#98FB98]" />
              ) : (
                <Icon className="h-4 w-4" />
              )}
              <span className="hidden text-[11px] font-medium sm:block">{s.label}</span>
            </button>
          );
        })}
      </div>

      {/* Error Box */}
      {error && (
        <div className="mb-5 rounded-xl border border-amber-400/70 bg-amber-500/15 px-4 py-3 text-sm text-amber-200">
          {error}
        </div>
      )}

      {/* Step 1 */}
      {step === 1 && (
        <div className="space-y-5">
          <div>
            <label className={LABEL_CLS}>ประเภทสมาคม (ใช้กำหนดชุดกองทุนเริ่มต้น)</label>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {ASSOC_TYPE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    update('assocType', opt.value);
                    if (opt.value === 'CLUB') update('isRegisteredJuristic', false);
                  }}
                  className={`rounded-xl border p-3 text-left transition ${
                    form.assocType === opt.value
                      ? 'border-[#98FB98] bg-[#0a1128]'
                      : 'border-white/15 bg-[#0B1528]/60 hover:border-cyan-300/60'
                  }`}
                >
                  <p className="text-sm font-semibold text-white">{opt.labelTh}</p>
                  <p className="mt-0.5 text-xs text-slate-300">{opt.hintTh}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className={LABEL_CLS}>ชื่อสมาคม / ชมรม (ภาษาไทย) *</label>
              <input
                className={INPUT_CLS}
                value={form.nameTh}
                onChange={(e) => update('nameTh', e.target.value)}
                placeholder="เช่น สมาคมข้าราชการบำนาญผู้บริหารมัธยมศึกษาจังหวัดสุรินทร์"
              />
            </div>
            <div>
              <label className={LABEL_CLS}>ชื่อภาษาอังกฤษ (ถ้ามี)</label>
              <input
                className={INPUT_CLS}
                value={form.nameEn ?? ''}
                onChange={(e) => update('nameEn', e.target.value)}
                placeholder="Surin Retired Administrators Association"
              />
            </div>
            <div>
              <label className={LABEL_CLS}>ชื่อย่อสำหรับ Prefix เอกสาร</label>
              <input
                className={INPUT_CLS}
                value={form.shortNameTh ?? ''}
                onChange={(e) => update('shortNameTh', e.target.value)}
                placeholder="เช่น สบม."
              />
            </div>
            <div className="sm:col-span-2">
              <label className={LABEL_CLS}>URL Slug หน้าเว็บสาธารณะ *</label>
              <div className="flex items-center overflow-hidden rounded-lg border border-white/20 bg-[#0a1128]">
                <span className="border-r border-white/15 px-3 text-xs text-cyan-200">
                  niivaa.com/a/
                </span>
                <input
                  className="h-10 flex-1 bg-transparent px-3 font-mono text-sm text-white focus:outline-none"
                  value={form.slug}
                  onChange={(e) => update('slug', sanitizeSlug(e.target.value))}
                  placeholder="surin-rssa"
                />
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-white/15 bg-[#0B1528]/60 p-4">
            <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-white">
              <input
                type="checkbox"
                checked={form.isRegisteredJuristic}
                onChange={(e) => update('isRegisteredJuristic', e.target.checked)}
                className="h-4 w-4 accent-[#008080]"
              />
              จดทะเบียนเป็นสมาคมนิติบุคคลแล้ว (แสดงเลขทะเบียน ส.ค.4 บนหัวเอกสาร)
            </label>
            <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {form.isRegisteredJuristic && (
                <div>
                  <label className={LABEL_CLS}>เลขทะเบียนสมาคม (ส.ค.4)</label>
                  <input
                    className={INPUT_CLS}
                    value={form.registrationNo ?? ''}
                    onChange={(e) => update('registrationNo', e.target.value)}
                    placeholder="เช่น จ.12/2565"
                  />
                </div>
              )}
              <div>
                <label className={LABEL_CLS}>เลขประจำตัวผู้เสียภาษี 13 หลัก (ถ้ามี)</label>
                <input
                  className={INPUT_CLS}
                  maxLength={13}
                  value={form.taxId ?? ''}
                  onChange={(e) => update('taxId', e.target.value.replace(/\D/g, ''))}
                  placeholder="0993000xxxxxx"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Step 2 */}
      {step === 2 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className={LABEL_CLS}>ชื่อวาระคณะกรรมการชุดปัจจุบัน *</label>
            <input
              className={INPUT_CLS}
              value={form.termLabel}
              onChange={(e) => update('termLabel', e.target.value)}
              placeholder="วาระปี 2569–2571"
            />
          </div>
          <div className="sm:col-span-2">
            <label className={LABEL_CLS}>ชื่อนายกสมาคม / ประธานชมรม *</label>
            <input
              className={INPUT_CLS}
              value={form.presidentName}
              onChange={(e) => update('presidentName', e.target.value)}
              placeholder="ระบุคำนำหน้าและชื่อ-นามสกุล"
            />
          </div>
          <div>
            <label className={LABEL_CLS}>เบอร์โทรนายกสมาคม</label>
            <input
              className={INPUT_CLS}
              value={form.presidentPhone ?? ''}
              onChange={(e) => update('presidentPhone', e.target.value)}
              placeholder="08x-xxx-xxxx"
            />
          </div>
          <div>
            <label className={LABEL_CLS}>อีเมลนายกสมาคม</label>
            <input
              type="email"
              className={INPUT_CLS}
              value={form.presidentEmail ?? ''}
              onChange={(e) => update('presidentEmail', e.target.value)}
              placeholder="president@example.com"
            />
          </div>
          <div>
            <label className={LABEL_CLS}>ชื่อเหรัญญิก (ถ้ามี)</label>
            <input
              className={INPUT_CLS}
              value={form.treasurerName ?? ''}
              onChange={(e) => update('treasurerName', e.target.value)}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>ชื่อเลขานุการ (ถ้ามี)</label>
            <input
              className={INPUT_CLS}
              value={form.secretaryName ?? ''}
              onChange={(e) => update('secretaryName', e.target.value)}
            />
          </div>
          <div className="mt-2 border-t border-white/15 pt-4 text-sm font-semibold text-cyan-200 sm:col-span-2">
            ที่ตั้งและช่องทางติดต่อกลางของสมาคม
          </div>
          <div>
            <label className={LABEL_CLS}>เบอร์โทรสำนักงานสมาคม</label>
            <input
              className={INPUT_CLS}
              value={form.phone ?? ''}
              onChange={(e) => update('phone', e.target.value)}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>อีเมลสมาคม</label>
            <input
              type="email"
              className={INPUT_CLS}
              value={form.email ?? ''}
              onChange={(e) => update('email', e.target.value)}
            />
          </div>
          <div className="sm:col-span-2">
            <label className={LABEL_CLS}>เลขที่ / หมู่ / ถนน</label>
            <input
              className={INPUT_CLS}
              value={form.addressLine ?? ''}
              onChange={(e) => update('addressLine', e.target.value)}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>ตำบล / แขวง</label>
            <input
              className={INPUT_CLS}
              value={form.subdistrict ?? ''}
              onChange={(e) => update('subdistrict', e.target.value)}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>อำเภอ / เขต</label>
            <input
              className={INPUT_CLS}
              value={form.district ?? ''}
              onChange={(e) => update('district', e.target.value)}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>จังหวัด</label>
            <input
              className={INPUT_CLS}
              value={form.province ?? ''}
              onChange={(e) => update('province', e.target.value)}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>รหัสไปรษณีย์</label>
            <input
              className={INPUT_CLS}
              maxLength={5}
              value={form.postalCode ?? ''}
              onChange={(e) => update('postalCode', e.target.value.replace(/\D/g, ''))}
            />
          </div>
          <div className="sm:col-span-2">
            <label className={LABEL_CLS}>LINE OA ID (ถ้ามี)</label>
            <input
              className={INPUT_CLS}
              value={form.lineOaId ?? ''}
              onChange={(e) => update('lineOaId', e.target.value)}
              placeholder="@yourassociation"
            />
          </div>
        </div>
      )}

      {/* Step 3: โลโก้ & ธีม 6 สี (ช่องสี 5–6 รวมอยู่ใน ThemeColorEditor) */}
      {step === 3 && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 rounded-xl border border-white/15 bg-[#0B1528]/60 p-4 sm:grid-cols-[auto_1fr]">
            <div className="flex flex-col items-center gap-2">
              <LogoAvatar
                src={displayedLogoUrl}
                alt={form.nameTh || 'โลโก้สมาคม'}
                mode={form.logoBgMode}
                sizeClass="h-20 w-20"
              />
              <label
                className={`flex cursor-pointer items-center gap-1.5 rounded-lg border border-cyan-300/60 bg-[#008080]/30 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#008080]/50 ${
                  uploading || isPending ? 'pointer-events-none opacity-60' : ''
                }`}
              >
                <Upload className="h-3.5 w-3.5" />
                {uploading ? 'กำลังอัปโหลด...' : displayedLogoUrl ? 'เปลี่ยนโลโก้' : 'อัปโหลดโลโก้'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  disabled={uploading || isPending}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    void handleFileUpload(file, 'logo');
                    e.target.value = '';
                  }}
                />
              </label>
              {displayedLogoUrl && !createdReadySlug && (
                <button
                  type="button"
                  onClick={clearLogo}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/20 px-2.5 py-1 text-[11px] text-slate-300 transition hover:border-red-400/60 hover:text-red-200"
                >
                  <X className="h-3 w-3" />
                  ล้างโลโก้
                </button>
              )}
            </div>

            <div className="space-y-3">
              <div>
                <label className={LABEL_CLS}>หรือวางลิงก์โลโก้ (Cloudflare R2 URL)</label>
                <input
                  className={INPUT_CLS}
                  value={form.logoUrl ?? ''}
                  onChange={(e) => {
                    clearPendingLogo();
                    update('logoUrl', e.target.value);
                  }}
                  placeholder="https://cdn.niivaa.com/..."
                />
              </div>

              {pendingLogoFile && (
                <p className="text-xs text-cyan-200">
                  ไฟล์ที่เลือก: <span className="font-medium text-white">{pendingLogoFile.name}</span>{' '}
                  ({formatFileSize(pendingLogoFile.size)})
                </p>
              )}

              {logoNotice && (
                <p className="rounded-lg border border-emerald-400/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
                  {logoNotice}
                </p>
              )}

              <div>
                <label className={LABEL_CLS}>รูปแบบกรอบรองพื้นโลโก้ (เหมาะกับไฟล์ JPG พื้นขาว)</label>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ['TRANSPARENT', 'พื้นโปร่งใส'],
                      ['WHITE_CIRCLE', 'วงกลมขาวรองพื้น'],
                      ['WHITE_ROUNDED', 'สี่เหลี่ยมมนขาว'],
                    ] as const
                  ).map(([val, text]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => update('logoBgMode', val)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                        form.logoBgMode === val
                          ? 'border-[#98FB98] bg-[#008080]/40 text-white'
                          : 'border-white/20 bg-[#0a1128] text-slate-300 hover:border-cyan-300/50'
                      }`}
                    >
                      {text}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <ThemeColorEditor
            presetKey={form.presetKey}
            theme={{
              bgPrimary: form.bgPrimary,
              bgModal: form.bgModal,
              borderAccent: form.borderAccent,
              btnPrimary: form.btnPrimary,
              textPrimary: form.textPrimary,
              textModal: form.textModal,
            }}
            assocName={form.nameTh}
            logoUrl={displayedLogoUrl}
            logoBgMode={form.logoBgMode}
            onChange={({ presetKey, theme }) =>
              setForm((prev) => ({
                ...prev,
                presetKey,
                bgPrimary: theme.bgPrimary,
                bgModal: theme.bgModal,
                borderAccent: theme.borderAccent,
                btnPrimary: theme.btnPrimary,
                textPrimary: theme.textPrimary ?? prev.textPrimary,
                textModal: theme.textModal ?? prev.textModal,
              }))
            }
          />
        </div>
      )}

      {/* Step 4 */}
      {step === 4 && (
        <div className="space-y-5">
          <div className="flex gap-2">
            {(
              [
                ['STUDIO_TEMPLATE', 'สร้างจาก Banner Studio (แนะนำ)'],
                ['UPLOAD_IMAGE', 'นำเข้าภาพสำเร็จรูป (1600×400 px)'],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => update('bannerMode', mode)}
                className={`rounded-xl border px-4 py-2 text-xs font-semibold transition sm:text-sm ${
                  form.bannerMode === mode
                    ? 'border-[#98FB98] bg-[#008080]/40 text-white'
                    : 'border-white/15 bg-[#0B1528]/60 text-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {form.bannerMode === 'STUDIO_TEMPLATE' ? (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {BANNER_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.key}
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      bannerTemplateKey: tpl.key,
                      bannerBadge: tpl.defaultBadge,
                      bannerTitle: tpl.defaultTitle,
                      bannerSubtitle: tpl.defaultSubtitle,
                      bannerCtaLabel: tpl.defaultCta,
                    }))
                  }
                  className={`rounded-xl border p-3 text-left text-xs transition ${
                    form.bannerTemplateKey === tpl.key
                      ? 'border-[#98FB98] bg-[#0a1128] text-white'
                      : 'border-white/15 bg-[#0B1528]/60 text-slate-300 hover:border-cyan-300/60'
                  }`}
                >
                  {tpl.labelTh}
                </button>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 rounded-xl border border-white/15 bg-[#0B1528]/60 p-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className={LABEL_CLS}>
                  URL ภาพแบนเนอร์ (แนะนำอัตราส่วน 4:1 เช่น 1600×400 px)
                </label>
                <div className="flex gap-2">
                  <input
                    className={INPUT_CLS}
                    value={form.bannerImageUrl ?? ''}
                    onChange={(e) => update('bannerImageUrl', e.target.value)}
                    placeholder="https://cdn.niivaa.com/banners/..."
                  />
                  <label className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-cyan-300/60 bg-[#008080]/30 px-3 text-xs font-medium text-white">
                    <Upload className="h-3.5 w-3.5" />
                    อัปโหลด
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      disabled={uploading || isPending}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        void handleFileUpload(file, 'banner');
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className={LABEL_CLS}>
                  ความเข้ม Gradient Overlay ทับภาพ: {Math.round(form.bannerOverlayOpacity * 100)}%
                </label>
                <input
                  type="range"
                  min={0}
                  max={0.9}
                  step={0.05}
                  value={form.bannerOverlayOpacity}
                  onChange={(e) => update('bannerOverlayOpacity', Number(e.target.value))}
                  className="w-full accent-[#008080]"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className={LABEL_CLS}>ป้ายข้อความ (Badge)</label>
              <input
                className={INPUT_CLS}
                value={form.bannerBadge ?? ''}
                onChange={(e) => update('bannerBadge', e.target.value)}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>ข้อความปุ่ม CTA</label>
              <input
                className={INPUT_CLS}
                value={form.bannerCtaLabel ?? ''}
                onChange={(e) => update('bannerCtaLabel', e.target.value)}
              />
            </div>
            <div className="sm:col-span-2">
              <label className={LABEL_CLS}>หัวข้อหลักแบนเนอร์ *</label>
              <input
                className={INPUT_CLS}
                value={form.bannerTitle}
                onChange={(e) => update('bannerTitle', e.target.value)}
              />
            </div>
            <div className="sm:col-span-2">
              <label className={LABEL_CLS}>คำโปรยรอง</label>
              <input
                className={INPUT_CLS}
                value={form.bannerSubtitle ?? ''}
                onChange={(e) => update('bannerSubtitle', e.target.value)}
              />
            </div>
          </div>

          {/* Banner Live Preview */}
          <div
            className="relative overflow-hidden rounded-2xl border p-6"
            style={{ backgroundColor: form.bgPrimary, borderColor: form.borderAccent }}
          >
            {form.bannerMode === 'UPLOAD_IMAGE' && form.bannerImageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={form.bannerImageUrl}
                alt="Banner preview"
                className="absolute inset-0 h-full w-full object-cover"
              />
            )}
            <div
              className="absolute inset-0"
              style={{
                background:
                  form.bannerMode === 'UPLOAD_IMAGE'
                    ? `rgba(10, 17, 40, ${form.bannerOverlayOpacity})`
                    : `linear-gradient(125deg, ${form.bgModal} 0%, ${form.bgPrimary} 100%)`,
              }}
            />
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
              <div
                className="max-w-xl space-y-2"
                style={{
                  color:
                    form.bannerMode === 'UPLOAD_IMAGE'
                      ? '#FFFFFF'
                      : normalizeHexColor(form.textModal, '#FFFFFF'),
                }}
              >
                {form.bannerBadge && (
                  <span
                    className="inline-block rounded-full border px-3 py-0.5 text-xs font-medium"
                    style={{ borderColor: form.borderAccent, color: form.borderAccent }}
                  >
                    {form.bannerBadge}
                  </span>
                )}
                <h2 className="text-xl font-bold sm:text-2xl">{form.bannerTitle}</h2>
                <p className="text-xs opacity-85 sm:text-sm">{form.bannerSubtitle}</p>
              </div>
              {form.bannerCtaLabel && (
                <span
                  className="rounded-xl px-4 py-2.5 text-sm font-semibold shadow"
                  style={{ backgroundColor: form.btnPrimary, color: primaryBtnTextColor }}
                >
                  {form.bannerCtaLabel}
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Step 5 */}
      {step === 5 && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className={LABEL_CLS}>รอบปีบัญชีสมาคม</label>
              <select
                className={INPUT_CLS}
                value={form.fiscalYearStartMonth}
                onChange={(e) =>
                  update('fiscalYearStartMonth', Number(e.target.value) === 10 ? 10 : 1)
                }
              >
                <option value={1}>1 มกราคม – 31 ธันวาคม (ปีปฏิทิน)</option>
                <option value={10}>1 ตุลาคม – 30 กันยายน (ปีงบราชการ)</option>
              </select>
            </div>
            <div>
              <label className={LABEL_CLS}>รูปแบบตัวเลขเริ่มต้นบนเอกสาร A4/PDF</label>
              <select
                className={INPUT_CLS}
                value={form.defaultDigitMode}
                onChange={(e) =>
                  update('defaultDigitMode', e.target.value === 'THAI' ? 'THAI' : 'ARABIC')
                }
              >
                <option value="ARABIC">เลขอารบิก (1,250.00)</option>
                <option value="THAI">
                  เลขไทย TH Sarabun IT๙ ({formatDigits('1,250.00', 'THAI')})
                </option>
              </select>
            </div>
          </div>

          <div className="rounded-xl border border-white/15 bg-[#0B1528]/60 p-4">
            <p className="mb-2 text-sm font-semibold text-cyan-200">
              ผังกองทุนที่จะสร้างให้อัตโนมัติ ({fundPreview.length} กองทุน)
            </p>
            <div className="flex flex-wrap gap-2">
              {fundPreview.map((f) => (
                <span
                  key={f.code}
                  className="rounded-lg border border-teal-400/50 bg-[#002B49] px-3 py-1 text-xs text-white"
                >
                  {f.code}: {f.name_th}
                </span>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 rounded-xl border border-white/15 bg-[#0B1528]/60 p-4 sm:grid-cols-2">
            <div className="text-sm font-semibold text-white sm:col-span-2">
              บัญชีธนาคารหลัก (ไม่บังคับ — ข้ามแล้วตั้งค่าภายหลังได้)
            </div>
            <div>
              <label className={LABEL_CLS}>ธนาคาร</label>
              <select
                className={INPUT_CLS}
                value={form.bankCode ?? 'KTB'}
                onChange={(e) => update('bankCode', e.target.value)}
              >
                {THAI_BANKS.map((b) => (
                  <option key={b.code} value={b.code}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL_CLS}>เลขที่บัญชี</label>
              <input
                className={INPUT_CLS}
                value={form.bankAccountNo ?? ''}
                onChange={(e) => update('bankAccountNo', e.target.value)}
                placeholder="xxx-x-xxxxx-x"
              />
            </div>
            <div>
              <label className={LABEL_CLS}>ชื่อบัญชี</label>
              <input
                className={INPUT_CLS}
                value={form.bankAccountName ?? ''}
                onChange={(e) => update('bankAccountName', e.target.value)}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>สาขา / PromptPay ID (ถ้ามี)</label>
              <input
                className={INPUT_CLS}
                value={form.promptpayId ?? ''}
                onChange={(e) => update('promptpayId', e.target.value)}
                placeholder="เลขผู้เสียภาษี / เบอร์โทรพร้อมเพย์"
              />
            </div>
            <div>
              <label className={LABEL_CLS}>ยอดยกมาเงินสดในมือ (บาท)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                className={INPUT_CLS}
                value={form.openingCashBalance}
                onChange={(e) => update('openingCashBalance', Number(e.target.value) || 0)}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>ยอดยกมาเงินฝากธนาคาร (บาท)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                className={INPUT_CLS}
                value={form.openingBankBalance}
                onChange={(e) => update('openingBankBalance', Number(e.target.value) || 0)}
              />
            </div>
          </div>
        </div>
      )}

      {/* Navigation Footer */}
      <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-5">
        <button
          type="button"
          disabled={step === 1 || isPending || uploading || Boolean(createdReadySlug)}
          onClick={() => setStep((s) => Math.max(1, s - 1))}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 px-4 py-2 text-sm text-white hover:border-cyan-300 disabled:opacity-40"
        >
          <ChevronLeft className="h-4 w-4" />
          ย้อนกลับ
        </button>

        <div className="flex flex-wrap items-center gap-2.5">
          {step === 5 && !createdReadySlug && (
            <button
              type="button"
              disabled={isPending || uploading}
              onClick={() => handleSubmit(true)}
              className="rounded-xl border border-amber-300/60 bg-amber-500/15 px-4 py-2 text-sm font-medium text-amber-200 hover:bg-amber-500/25 disabled:opacity-50"
            >
              ข้ามการเงินและเข้าสู่แดชบอร์ด
            </button>
          )}
          {step < 5 ? (
            <button
              type="button"
              onClick={() => validateStep(step) && setStep((s) => Math.min(5, s + 1))}
              className="inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-sm font-semibold shadow hover:brightness-110"
              style={{ backgroundColor: form.btnPrimary, color: primaryBtnTextColor }}
            >
              ถัดไป
              <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={isPending || uploading}
              onClick={() => handleSubmit(false)}
              className="inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-sm font-semibold shadow hover:brightness-110 disabled:opacity-60"
              style={{ backgroundColor: form.btnPrimary, color: primaryBtnTextColor }}
            >
              {uploading
                ? 'กำลังอัปโหลดโลโก้...'
                : isPending
                ? 'กำลังบันทึก...'
                : createdReadySlug
                ? 'เข้าสู่แดชบอร์ด'
                : 'เสร็จสิ้นและเข้าสู่ระบบ'}
              <CheckCircle2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}