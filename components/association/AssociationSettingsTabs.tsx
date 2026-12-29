// components/association/AssociationSettingsTabs.tsx
'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Building2,
  Check,
  Copy,
  ExternalLink,
  FileText,
  Lock,
  MapPin,
  Palette,
  Save,
  Upload,
  Users,
} from 'lucide-react';
import {
  updateAssociationProfileAction,
  updateCurrentBoardTermAction,
  updateThemeAndLogoAction,
} from '@/app/(association)/smartassociation/[slug]/settings/actions';
import {
  ASSOC_TYPE_OPTIONS,
  THEME_PRESETS,
  normalizeSlugInput,
  sanitizeSlug,
  type AssocRole,
  type AssocType,
  type LogoBgMode,
} from '@/lib/association/theme-presets';
import { getReadableTextColor } from '@/lib/association/theme-utils';
import { uploadAssociationAsset } from '@/lib/association/image-compress';
import { LogoAvatar } from './LogoAvatar';
import { ThemeColorEditor } from './ThemeColorEditor';

type TabKey = 'org' | 'contact' | 'board' | 'brand' | 'docs';

interface AssociationRecord {
  id: string;
  name_th?: string | null;
  name_en?: string | null;
  short_name_th?: string | null;
  slug?: string | null;
  assoc_type?: string | null;
  is_registered_juristic?: boolean | null;
  registration_no?: string | null;
  tax_id?: string | null;
  founded_date?: string | null;
  vision_motto?: string | null;
  address_line?: string | null;
  subdistrict?: string | null;
  district?: string | null;
  province?: string | null;
  postal_code?: string | null;
  phone?: string | null;
  email?: string | null;
  line_oa_id?: string | null;
  line_oa_qr_url?: string | null;
  facebook_url?: string | null;
  website_url?: string | null;
  map_url?: string | null;
  logo_url?: string | null;
  logo_bg_mode?: string | null;
  seal_image_url?: string | null;
  fiscal_year_start_month?: number | null;
  default_digit_mode?: string | null;
  public_show_member_cnt?: boolean | null;
  public_show_finance_sum?: boolean | null;
}

interface ThemeRecord {
  preset_key?: string | null;
  bg_primary?: string | null;
  bg_modal?: string | null;
  border_accent?: string | null;
  btn_primary?: string | null;
  text_primary?: string | null; // เพิ่ม
  text_modal?: string | null;   // เพิ่ม
}

interface BoardTermRecord {
  id?: string | null;
  term_label?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  president_name?: string | null;
  president_phone?: string | null;
  president_email?: string | null;
  president_sig_url?: string | null;
  treasurer_name?: string | null;
  treasurer_sig_url?: string | null;
  secretary_name?: string | null;
  secretary_sig_url?: string | null;
  auditor_name?: string | null;
  bank_sign_rule?: string | null;
}

interface AssociationSettingsTabsProps {
  association: AssociationRecord;
  theme: ThemeRecord | null;
  currentBoard: BoardTermRecord | null;
  role: AssocRole;
}

const INPUT_CLS = [
  'h-10 w-full rounded-lg border border-white/20 px-3 text-sm text-white',
  'bg-[#0a1128] text-white placeholder:text-slate-400',
  'focus:border-[var(--assoc-border,#98FB98)] focus:outline-none',
  'disabled:cursor-not-allowed disabled:opacity-60',
].join(' ');

const TEXTAREA_CLS = [
  'w-full rounded-lg border border-white/20 p-3 text-sm text-white',
  'bg-[#0a1128]',
  'focus:border-[var(--assoc-border,#98FB98)] focus:outline-none',
  'disabled:opacity-60',
].join(' ');

const UPLOAD_BTN_CLS = [
  'flex h-10 shrink-0 cursor-pointer items-center rounded-lg',
  'border border-cyan-300/60 bg-[#008080]/30 px-3 text-xs text-white',
].join(' ');

const SAVE_BTN_CLS = [
  'inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm',
  'font-semibold shadow hover:brightness-110 disabled:opacity-60',
].join(' ');

const LABEL_CLS = 'mb-1 block text-xs font-medium text-slate-200';

export function AssociationSettingsTabs({
  association,
  theme,
  currentBoard,
  role,
}: AssociationSettingsTabsProps) {
  const router = useRouter();
  const [tab, setTab] = useState<TabKey>('org');
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [slugWarning, setSlugWarning] = useState(false);
  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const canEditProfile = ['ADMIN', 'PRESIDENT', 'SECRETARY'].includes(role);
  const canEditBrandAndBoard = ['ADMIN', 'PRESIDENT'].includes(role);

  const [profile, setProfile] = useState({
    nameTh: association.name_th ?? '',
    nameEn: association.name_en ?? '',
    shortNameTh: association.short_name_th ?? '',
    slug: association.slug ?? '',
    assocType: (association.assoc_type ?? 'GENERAL') as AssocType,
    isRegisteredJuristic: association.is_registered_juristic ?? true,
    registrationNo: association.registration_no ?? '',
    taxId: association.tax_id ?? '',
    foundedDate: association.founded_date ? association.founded_date.slice(0, 10) : '',
    visionMotto: association.vision_motto ?? '',
    addressLine: association.address_line ?? '',
    subdistrict: association.subdistrict ?? '',
    district: association.district ?? '',
    province: association.province ?? '',
    postalCode: association.postal_code ?? '',
    phone: association.phone ?? '',
    email: association.email ?? '',
    lineOaId: association.line_oa_id ?? '',
    lineOaQrUrl: association.line_oa_qr_url ?? '',
    facebookUrl: association.facebook_url ?? '',
    websiteUrl: association.website_url ?? '',
    mapUrl: association.map_url ?? '',
    fiscalYearStartMonth: (association.fiscal_year_start_month === 10 ? 10 : 1) as 1 | 10,
    defaultDigitMode: (association.default_digit_mode === 'THAI' ? 'THAI' : 'ARABIC') as
      | 'ARABIC'
      | 'THAI',
    publicShowMemberCnt: association.public_show_member_cnt ?? true,
    publicShowFinanceSum: association.public_show_finance_sum ?? false,
  });

  const fallback = THEME_PRESETS[0];
  const [brand, setBrand] = useState({
    logoUrl: association.logo_url ?? '',
    logoBgMode: (association.logo_bg_mode ?? 'WHITE_CIRCLE') as LogoBgMode,
    sealImageUrl: association.seal_image_url ?? '',
    presetKey: theme?.preset_key ?? fallback.key,
    bgPrimary: theme?.bg_primary ?? fallback.bgPrimary,
    bgModal: theme?.bg_modal ?? fallback.bgModal,
    borderAccent: theme?.border_accent ?? fallback.borderAccent,
    btnPrimary: theme?.btn_primary ?? fallback.btnPrimary,
    textPrimary: theme?.text_primary ?? fallback.textPrimary ?? '#FFFFFF', // เพิ่ม
    textModal: theme?.text_modal ?? fallback.textModal ?? '#FFFFFF',       // เพิ่ม
  });

  const [board, setBoard] = useState({
    boardTermId: currentBoard?.id ?? '',
    termLabel: currentBoard?.term_label ?? 'วาระปี 2569–2571',
    startDate: currentBoard?.start_date ? currentBoard.start_date.slice(0, 10) : '2026-01-01',
    endDate: currentBoard?.end_date ? currentBoard.end_date.slice(0, 10) : '2027-12-31',
    presidentName: currentBoard?.president_name ?? '',
    presidentPhone: currentBoard?.president_phone ?? '',
    presidentEmail: currentBoard?.president_email ?? '',
    presidentSigUrl: currentBoard?.president_sig_url ?? '',
    treasurerName: currentBoard?.treasurer_name ?? '',
    treasurerSigUrl: currentBoard?.treasurer_sig_url ?? '',
    secretaryName: currentBoard?.secretary_name ?? '',
    secretarySigUrl: currentBoard?.secretary_sig_url ?? '',
    auditorName: currentBoard?.auditor_name ?? '',
    bankSignRule: currentBoard?.bank_sign_rule ?? '',
  });

  const publicUrl = `https://niivaa.com/a/${profile.slug}`;
  const btnTextColor = getReadableTextColor(brand.btnPrimary);

  async function handleCopyUrl() {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setMessage({ type: 'err', text: 'คัดลอกลิงก์ไม่สำเร็จ' });
    }
  }

  async function handleUpload(
    file: File | undefined,
    kind: 'logo' | 'signature' | 'qr',
    target:
      | 'logoUrl'
      | 'sealImageUrl'
      | 'lineOaQrUrl'
      | 'presidentSigUrl'
      | 'treasurerSigUrl'
      | 'secretarySigUrl'
  ) {
    if (!file) return;
    setUploadingField(target);
    setMessage(null);
    const res = await uploadAssociationAsset(association.id, file, kind);
    setUploadingField(null);
    if (res.error) {
      setMessage({ type: 'err', text: res.error });
      return;
    }
    if (target === 'logoUrl' || target === 'sealImageUrl') {
      setBrand((prev) => ({ ...prev, [target]: res.url }));
    } else if (target === 'lineOaQrUrl') {
      setProfile((prev) => ({ ...prev, lineOaQrUrl: res.url }));
    } else {
      setBoard((prev) => ({ ...prev, [target]: res.url }));
    }
  }

  function saveProfile() {
    const cleanedSlug = sanitizeSlug(profile.slug);
    setProfile((prev) => ({ ...prev, slug: cleanedSlug }));
    setSlugWarning(false);
    setMessage(null);

    startTransition(async () => {
      const res = await updateAssociationProfileAction({
        associationId: association.id,
        ...profile,
        slug: cleanedSlug,
      });
      if (!res.ok) setMessage({ type: 'err', text: res.error });
      else {
        setMessage({ type: 'ok', text: 'บันทึกข้อมูลสมาคมเรียบร้อยแล้ว' });
        router.refresh();
      }
    });
  }

  function saveBrand() {
    setMessage(null);
    startTransition(async () => {
      const res = await updateThemeAndLogoAction({
        associationId: association.id,
        ...brand,
        textPrimary: brand.textPrimary, // เพิ่ม
        textModal: brand.textModal,     // เพิ่ม
      });
      if (!res.ok) setMessage({ type: 'err', text: res.error });
      else {
        setMessage({ type: 'ok', text: 'อัปเดตโลโก้และธีม 4 สีเรียบร้อยแล้ว' });
        router.refresh();
      }
    });
  }

  function saveBoard() {
    setMessage(null);
    startTransition(async () => {
      const res = await updateCurrentBoardTermAction({
        associationId: association.id,
        ...board,
      });
      if (!res.ok) setMessage({ type: 'err', text: res.error });
      else {
        setMessage({ type: 'ok', text: 'บันทึกข้อมูลคณะกรรมการชุดปัจจุบันเรียบร้อยแล้ว' });
        router.refresh();
      }
    });
  }

  const TABS: Array<{ key: TabKey; label: string; icon: typeof Building2 }> = [
    { key: 'org', label: 'ข้อมูลองค์กร', icon: Building2 },
    { key: 'contact', label: 'ที่ตั้ง & การติดต่อ', icon: MapPin },
    { key: 'board', label: 'คณะกรรมการ & ลงนาม', icon: Users },
    { key: 'brand', label: 'โลโก้ & ธีม 4 สี', icon: Palette },
    { key: 'docs', label: 'เอกสาร & ระบบ', icon: FileText },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div
        className={[
          'flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-5',
          'border-[var(--assoc-border,#98FB98)]/40 bg-[var(--assoc-modal,#002B49)]',
        ].join(' ')}
      >
        <div className="flex items-center gap-4">
          <LogoAvatar
            src={brand.logoUrl}
            alt={profile.nameTh}
            mode={brand.logoBgMode}
            sizeClass="h-14 w-14"
          />
          <div>
            <h1 className="text-xl font-bold text-white">ตั้งค่าสมาคม</h1>
            <p className="text-xs text-slate-300">{profile.nameTh}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/smartassociation/${profile.slug}/dashboard`}
            className={[
              'rounded-lg border border-white/20 px-3 py-1.5 text-xs font-medium',
              'text-white hover:border-[var(--assoc-border,#98FB98)]',
            ].join(' ')}
          >
            กลับแดชบอร์ด
          </Link>
          <Link
            href={`/a/${profile.slug}`}
            target="_blank"
            className={[
              'inline-flex items-center gap-1.5 rounded-lg border border-cyan-300/60',
              'bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-200',
              'hover:bg-cyan-500/20',
            ].join(' ')}
          >
            ดูหน้าเว็บแรก
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
          <Link
            href={`/smartassociation/${profile.slug}/settings/banners`}
            className={[
              'rounded-lg border border-[var(--assoc-border,#98FB98)]/60',
              'bg-[var(--assoc-btn,#008080)]/30 px-3 py-1.5 text-xs font-medium',
              'text-white hover:bg-[var(--assoc-btn,#008080)]/50',
            ].join(' ')}
          >
            จัดการ Banner Studio
          </Link>
        </div>
      </div>

      {!canEditProfile && (
        <div
          className={[
            'flex items-center gap-2 rounded-xl border-2 border-amber-400',
            'bg-amber-950 px-4 py-2.5 text-xs font-medium text-amber-50 shadow-lg',
          ].join(' ')}
        >
          <Lock className="h-4 w-4 shrink-0" />
          บทบาทปัจจุบัน ({role}) สามารถดูข้อมูลได้อย่างเดียว ไม่สามารถแก้ไขการตั้งค่าได้
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          const tabCls = active
            ? 'border-[var(--assoc-border,#98FB98)] bg-[var(--assoc-btn,#008080)] text-white'
            : [
              'border-white/15 bg-[var(--assoc-modal,#002B49)]/70',
              'text-slate-300 hover:border-cyan-300/60',
            ].join(' ');
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setTab(t.key);
                setMessage(null);
              }}
              className={[
                'inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2',
                'text-xs font-semibold transition sm:text-sm',
                tabCls,
              ].join(' ')}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {message && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${message.type === 'ok'
            ? 'border-2 border-emerald-400 bg-emerald-950 text-emerald-50 shadow-lg'
            : 'border-2 border-amber-400 bg-amber-950 text-amber-50 shadow-lg'
            }`}
        >
          {message.text}
        </div>
      )}

      {/* Panel */}
      <div
        className={[
          'rounded-2xl border border-white/15 p-5 sm:p-6',
          'bg-[var(--assoc-modal,#002B49)]/90',
        ].join(' ')}
      >
        {tab === 'org' && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className={LABEL_CLS}>ชื่อสมาคม / ชมรม (ภาษาไทย)</label>
              <input
                disabled={!canEditProfile}
                className={INPUT_CLS}
                value={profile.nameTh}
                onChange={(e) => setProfile({ ...profile, nameTh: e.target.value })}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>ชื่อภาษาอังกฤษ</label>
              <input
                disabled={!canEditProfile}
                className={INPUT_CLS}
                value={profile.nameEn}
                onChange={(e) => setProfile({ ...profile, nameEn: e.target.value })}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>ชื่อย่อ (Prefix หัวเอกสาร)</label>
              <input
                disabled={!canEditProfile}
                className={INPUT_CLS}
                value={profile.shortNameTh}
                onChange={(e) => setProfile({ ...profile, shortNameTh: e.target.value })}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>ประเภทสมาคม</label>
              <select
                disabled={!canEditProfile}
                className={INPUT_CLS}
                value={profile.assocType}
                onChange={(e) =>
                  setProfile({ ...profile, assocType: e.target.value as AssocType })
                }
              >
                {ASSOC_TYPE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value} className="bg-[#0a1128] text-white">
                    {o.labelTh}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL_CLS}>วันที่ก่อตั้งสมาคม</label>
              <input
                type="date"
                disabled={!canEditProfile}
                className={INPUT_CLS}
                value={profile.foundedDate}
                onChange={(e) => setProfile({ ...profile, foundedDate: e.target.value })}
              />
            </div>

            <div className="sm:col-span-2">
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-medium text-slate-200">
                  URL หน้าเว็บสาธารณะสำหรับส่งเข้ากลุ่ม LINE
                </label>
                {canEditProfile && profile.nameEn.trim() && (
                  <button
                    type="button"
                    onClick={() => {
                      setProfile((prev) => ({ ...prev, slug: sanitizeSlug(prev.nameEn) }));
                      setSlugWarning(false);
                    }}
                    className="text-xs text-cyan-300 underline hover:text-[#98FB98]"
                  >
                    สร้างจากชื่ออังกฤษ
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <div
                  className={[
                    'flex flex-1 items-center overflow-hidden rounded-lg border',
                    'border-white/20 bg-[#0a1128]',
                    'focus-within:border-[var(--assoc-border,#98FB98)]',
                  ].join(' ')}
                >
                  <span className="shrink-0 border-r border-white/15 px-3 text-xs text-cyan-200">
                    niivaa.com/a/
                  </span>
                  <input
                    type="text"
                    disabled={!canEditProfile}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    lang="en"
                    className={[
                      'h-10 min-w-0 flex-1 bg-transparent px-3 font-mono text-sm',
                      'text-white placeholder:text-slate-500 focus:outline-none',
                      'disabled:opacity-60',
                    ].join(' ')}
                    value={profile.slug}
                    onChange={(e) => {
                      const { value, hadInvalid } = normalizeSlugInput(e.target.value);
                      setProfile((prev) => ({ ...prev, slug: value }));
                      setSlugWarning(hadInvalid);
                    }}
                    onBlur={() => {
                      setProfile((prev) => ({ ...prev, slug: sanitizeSlug(prev.slug) }));
                      setSlugWarning(false);
                    }}
                  />
                </div>
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className={[
                    'inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border',
                    'border-cyan-300/60 bg-cyan-500/10 px-3 text-xs font-medium text-cyan-200',
                  ].join(' ')}
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-[#98FB98]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copied ? 'คัดลอกแล้ว' : 'คัดลอก'}
                </button>
              </div>
              {slugWarning && (
                <p className="mt-1 text-xs text-amber-300">
                  ช่องนี้รับเฉพาะภาษาอังกฤษตัวเล็ก (a-z), ตัวเลข (0-9) และขีดกลาง (-) กรุณาสลับแป้นพิมพ์เป็นภาษาอังกฤษ
                </p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label className="flex cursor-pointer items-center gap-2 text-sm text-white">
                <input
                  type="checkbox"
                  disabled={!canEditProfile}
                  checked={profile.isRegisteredJuristic}
                  onChange={(e) =>
                    setProfile({ ...profile, isRegisteredJuristic: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#008080]"
                />
                จดทะเบียนสมาคมนิติบุคคล (ส.ค.4)
              </label>
            </div>
            {profile.isRegisteredJuristic && (
              <div>
                <label className={LABEL_CLS}>เลขทะเบียนสมาคม (ส.ค.4)</label>
                <input
                  disabled={!canEditProfile}
                  className={INPUT_CLS}
                  value={profile.registrationNo}
                  onChange={(e) => setProfile({ ...profile, registrationNo: e.target.value })}
                />
              </div>
            )}
            <div>
              <label className={LABEL_CLS}>เลขประจำตัวผู้เสียภาษี 13 หลัก</label>
              <input
                disabled={!canEditProfile}
                maxLength={13}
                className={INPUT_CLS}
                value={profile.taxId}
                onChange={(e) =>
                  setProfile({ ...profile, taxId: e.target.value.replace(/\D/g, '') })
                }
              />
            </div>
            <div className="sm:col-span-2">
              <label className={LABEL_CLS}>คำขวัญ / วัตถุประสงค์ย่อ (แสดงบนหน้าเว็บแรกและปก AGM)</label>
              <textarea
                rows={3}
                disabled={!canEditProfile}
                className={TEXTAREA_CLS}
                value={profile.visionMotto}
                onChange={(e) => setProfile({ ...profile, visionMotto: e.target.value })}
              />
            </div>
          </div>
        )}

        {tab === 'contact' && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className={LABEL_CLS}>บ้านเลขที่ / หมู่ / ถนน</label>
              <input
                disabled={!canEditProfile}
                className={INPUT_CLS}
                value={profile.addressLine}
                onChange={(e) => setProfile({ ...profile, addressLine: e.target.value })}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>ตำบล / แขวง</label>
              <input
                disabled={!canEditProfile}
                className={INPUT_CLS}
                value={profile.subdistrict}
                onChange={(e) => setProfile({ ...profile, subdistrict: e.target.value })}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>อำเภอ / เขต</label>
              <input
                disabled={!canEditProfile}
                className={INPUT_CLS}
                value={profile.district}
                onChange={(e) => setProfile({ ...profile, district: e.target.value })}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>จังหวัด</label>
              <input
                disabled={!canEditProfile}
                className={INPUT_CLS}
                value={profile.province}
                onChange={(e) => setProfile({ ...profile, province: e.target.value })}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>รหัสไปรษณีย์</label>
              <input
                disabled={!canEditProfile}
                maxLength={5}
                className={INPUT_CLS}
                value={profile.postalCode}
                onChange={(e) =>
                  setProfile({ ...profile, postalCode: e.target.value.replace(/\D/g, '') })
                }
              />
            </div>
            <div>
              <label className={LABEL_CLS}>โทรศัพท์สมาคม</label>
              <input
                disabled={!canEditProfile}
                className={INPUT_CLS}
                value={profile.phone}
                onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>อีเมลสมาคม</label>
              <input
                type="email"
                disabled={!canEditProfile}
                className={INPUT_CLS}
                value={profile.email}
                onChange={(e) => setProfile({ ...profile, email: e.target.value })}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>LINE OA ID</label>
              <input
                disabled={!canEditProfile}
                className={INPUT_CLS}
                value={profile.lineOaId}
                onChange={(e) => setProfile({ ...profile, lineOaId: e.target.value })}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>ลิงก์ภาพ LINE OA QR Code</label>
              <div className="flex gap-2">
                <input
                  disabled={!canEditProfile}
                  className={INPUT_CLS}
                  value={profile.lineOaQrUrl}
                  onChange={(e) => setProfile({ ...profile, lineOaQrUrl: e.target.value })}
                />
                {canEditProfile && (
                  <label className={UPLOAD_BTN_CLS}>
                    <Upload className="h-3.5 w-3.5" />
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleUpload(e.target.files?.[0], 'qr', 'lineOaQrUrl')}
                    />
                  </label>
                )}
              </div>
            </div>
            <div>
              <label className={LABEL_CLS}>Facebook Page URL</label>
              <input
                disabled={!canEditProfile}
                className={INPUT_CLS}
                value={profile.facebookUrl}
                onChange={(e) => setProfile({ ...profile, facebookUrl: e.target.value })}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Website เดิม (ถ้ามี)</label>
              <input
                disabled={!canEditProfile}
                className={INPUT_CLS}
                value={profile.websiteUrl}
                onChange={(e) => setProfile({ ...profile, websiteUrl: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <label className={LABEL_CLS}>ลิงก์ Google Maps ที่ตั้งสมาคม</label>
              <input
                disabled={!canEditProfile}
                className={INPUT_CLS}
                value={profile.mapUrl}
                onChange={(e) => setProfile({ ...profile, mapUrl: e.target.value })}
              />
            </div>
          </div>
        )}

        {tab === 'board' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
              <span>
                แก้ไขข้อมูลกรรมการชุดปัจจุบัน (หากเปลี่ยนวาระใหม่ ควรสร้างวาระใหม่เพื่อให้เอกสารปีเก่าไม่เปลี่ยนชื่อผู้ลงนาม)
              </span>
              <Link
                href="/smartassociation/settings/board-terms"
                className="font-medium text-cyan-200 underline"
              >
                ดูประวัติวาระทั้งหมด
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className={LABEL_CLS}>ชื่อวาระ</label>
                <input
                  disabled={!canEditBrandAndBoard}
                  className={INPUT_CLS}
                  value={board.termLabel}
                  onChange={(e) => setBoard({ ...board, termLabel: e.target.value })}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>วันที่เริ่มวาระ</label>
                <input
                  type="date"
                  disabled={!canEditBrandAndBoard}
                  className={INPUT_CLS}
                  value={board.startDate}
                  onChange={(e) => setBoard({ ...board, startDate: e.target.value })}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>วันที่สิ้นสุดวาระ</label>
                <input
                  type="date"
                  disabled={!canEditBrandAndBoard}
                  className={INPUT_CLS}
                  value={board.endDate}
                  onChange={(e) => setBoard({ ...board, endDate: e.target.value })}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className={LABEL_CLS}>ชื่อนายกสมาคม / ประธานชมรม</label>
                <input
                  disabled={!canEditBrandAndBoard}
                  className={INPUT_CLS}
                  value={board.presidentName}
                  onChange={(e) => setBoard({ ...board, presidentName: e.target.value })}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>โทรศัพท์นายกสมาคม</label>
                <input
                  disabled={!canEditBrandAndBoard}
                  className={INPUT_CLS}
                  value={board.presidentPhone}
                  onChange={(e) => setBoard({ ...board, presidentPhone: e.target.value })}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>อีเมลนายกสมาคม</label>
                <input
                  disabled={!canEditBrandAndBoard}
                  className={INPUT_CLS}
                  value={board.presidentEmail}
                  onChange={(e) => setBoard({ ...board, presidentEmail: e.target.value })}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>URL ลายเซ็นนายกสมาคม (PNG โปร่งใส)</label>
                <div className="flex gap-2">
                  <input
                    disabled={!canEditBrandAndBoard}
                    className={INPUT_CLS}
                    value={board.presidentSigUrl}
                    onChange={(e) => setBoard({ ...board, presidentSigUrl: e.target.value })}
                  />
                  {canEditBrandAndBoard && (
                    <label className={UPLOAD_BTN_CLS}>
                      <Upload className="h-3.5 w-3.5" />
                      <input
                        type="file"
                        accept="image/png,image/webp"
                        className="hidden"
                        onChange={(e) =>
                          handleUpload(e.target.files?.[0], 'signature', 'presidentSigUrl')
                        }
                      />
                    </label>
                  )}
                </div>
              </div>
              <div>
                <label className={LABEL_CLS}>ชื่อผู้ตรวจสอบบัญชีประจำวาระ</label>
                <input
                  disabled={!canEditBrandAndBoard}
                  className={INPUT_CLS}
                  value={board.auditorName}
                  onChange={(e) => setBoard({ ...board, auditorName: e.target.value })}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>ชื่อเหรัญญิก</label>
                <input
                  disabled={!canEditBrandAndBoard}
                  className={INPUT_CLS}
                  value={board.treasurerName}
                  onChange={(e) => setBoard({ ...board, treasurerName: e.target.value })}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>URL ลายเซ็นเหรัญญิก</label>
                <div className="flex gap-2">
                  <input
                    disabled={!canEditBrandAndBoard}
                    className={INPUT_CLS}
                    value={board.treasurerSigUrl}
                    onChange={(e) => setBoard({ ...board, treasurerSigUrl: e.target.value })}
                  />
                  {canEditBrandAndBoard && (
                    <label className={UPLOAD_BTN_CLS}>
                      <Upload className="h-3.5 w-3.5" />
                      <input
                        type="file"
                        accept="image/png,image/webp"
                        className="hidden"
                        onChange={(e) =>
                          handleUpload(e.target.files?.[0], 'signature', 'treasurerSigUrl')
                        }
                      />
                    </label>
                  )}
                </div>
              </div>
              <div>
                <label className={LABEL_CLS}>ชื่อเลขานุการ</label>
                <input
                  disabled={!canEditBrandAndBoard}
                  className={INPUT_CLS}
                  value={board.secretaryName}
                  onChange={(e) => setBoard({ ...board, secretaryName: e.target.value })}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>URL ลายเซ็นเลขานุการ</label>
                <div className="flex gap-2">
                  <input
                    disabled={!canEditBrandAndBoard}
                    className={INPUT_CLS}
                    value={board.secretarySigUrl}
                    onChange={(e) => setBoard({ ...board, secretarySigUrl: e.target.value })}
                  />
                  {canEditBrandAndBoard && (
                    <label className={UPLOAD_BTN_CLS}>
                      <Upload className="h-3.5 w-3.5" />
                      <input
                        type="file"
                        accept="image/png,image/webp"
                        className="hidden"
                        onChange={(e) =>
                          handleUpload(e.target.files?.[0], 'signature', 'secretarySigUrl')
                        }
                      />
                    </label>
                  )}
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className={LABEL_CLS}>
                  เงื่อนไขสั่งจ่ายบัญชีธนาคาร (แสดงอ้างอิงในใบขอถอนเงิน)
                </label>
                <input
                  disabled={!canEditBrandAndBoard}
                  className={INPUT_CLS}
                  value={board.bankSignRule}
                  onChange={(e) => setBoard({ ...board, bankSignRule: e.target.value })}
                  placeholder="เช่น นายกสมาคมหรืออุปนายก ลงนามร่วมกับเหรัญญิก (2 ใน 3 ท่าน)"
                />
              </div>
            </div>
          </div>
        )}

        {tab === 'brand' && (
          <div className="space-y-6">
            <div
              className={[
                'grid grid-cols-1 gap-4 rounded-xl border border-white/15',
                'bg-[#0B1528]/60 p-4 sm:grid-cols-[auto_1fr]',
              ].join(' ')}
            >
              <div className="flex flex-col items-center gap-2">
                <LogoAvatar
                  src={brand.logoUrl}
                  alt={profile.nameTh}
                  mode={brand.logoBgMode}
                  sizeClass="h-20 w-20"
                />
                {canEditBrandAndBoard && (
                  <label
                    className={[
                      'flex cursor-pointer items-center gap-1.5 rounded-lg border',
                      'border-cyan-300/60 bg-[#008080]/30 px-3 py-1.5 text-xs text-white',
                    ].join(' ')}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {uploadingField === 'logoUrl' ? 'กำลังอัปโหลด...' : 'เปลี่ยนโลโก้'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => handleUpload(e.target.files?.[0], 'logo', 'logoUrl')}
                    />
                  </label>
                )}
              </div>
              <div className="space-y-3">
                <div>
                  <label className={LABEL_CLS}>URL โลโก้สมาคม</label>
                  <input
                    disabled={!canEditBrandAndBoard}
                    className={INPUT_CLS}
                    value={brand.logoUrl}
                    onChange={(e) => setBrand({ ...brand, logoUrl: e.target.value })}
                  />
                </div>
                <div>
                  <label className={LABEL_CLS}>กรอบรองพื้นโลโก้</label>
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        ['TRANSPARENT', 'โปร่งใส'],
                        ['WHITE_CIRCLE', 'วงกลมขาว'],
                        ['WHITE_ROUNDED', 'สี่เหลี่ยมมนขาว'],
                      ] as const
                    ).map(([v, label]) => {
                      const modeCls =
                        brand.logoBgMode === v
                          ? 'border-[var(--assoc-border,#98FB98)] bg-[#008080]/40 text-white'
                          : 'border-white/20 bg-[#0a1128] text-slate-300';
                      return (
                        <button
                          key={v}
                          type="button"
                          disabled={!canEditBrandAndBoard}
                          onClick={() => setBrand({ ...brand, logoBgMode: v })}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-medium disabled:opacity-50 ${modeCls}`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <label className={LABEL_CLS}>
                    URL ตราประทับสมาคม (ใช้ประกอบใบเสร็จรับเงิน/ใบสำคัญ A4)
                  </label>
                  <div className="flex gap-2">
                    <input
                      disabled={!canEditBrandAndBoard}
                      className={INPUT_CLS}
                      value={brand.sealImageUrl}
                      onChange={(e) => setBrand({ ...brand, sealImageUrl: e.target.value })}
                    />
                    {canEditBrandAndBoard && (
                      <label className={UPLOAD_BTN_CLS}>
                        <Upload className="h-3.5 w-3.5" />
                        <input
                          type="file"
                          accept="image/png,image/webp"
                          className="hidden"
                          onChange={(e) =>
                            handleUpload(e.target.files?.[0], 'signature', 'sealImageUrl')
                          }
                        />
                      </label>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <ThemeColorEditor
              presetKey={brand.presetKey}
              theme={{
                bgPrimary: brand.bgPrimary,
                bgModal: brand.bgModal,
                borderAccent: brand.borderAccent,
                btnPrimary: brand.btnPrimary,
                textPrimary: brand.textPrimary, // เพิ่ม
                textModal: brand.textModal,     // เพิ่ม
              }}
              assocName={profile.nameTh}
              logoUrl={brand.logoUrl}
              logoBgMode={brand.logoBgMode}
              disabled={!canEditBrandAndBoard}
              onChange={({ presetKey, theme: t }) =>
                setBrand((prev) => ({
                  ...prev, presetKey, ...t, textPrimary: t.textPrimary ?? prev.textPrimary,
                  textModal: t.textModal ?? prev.textModal,
                }))
              }
            />
          </div>
        )}

        {tab === 'docs' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className={LABEL_CLS}>รอบปีบัญชีสมาคม</label>
                <select
                  disabled={!canEditProfile}
                  className={INPUT_CLS}
                  value={profile.fiscalYearStartMonth}
                  onChange={(e) =>
                    setProfile({
                      ...profile,
                      fiscalYearStartMonth: Number(e.target.value) === 10 ? 10 : 1,
                    })
                  }
                >
                  <option value={1} className="bg-[#0a1128] text-white">
                    1 มกราคม – 31 ธันวาคม
                  </option>
                  <option value={10} className="bg-[#0a1128] text-white">
                    1 ตุลาคม – 30 กันยายน (ปีงบราชการ)
                  </option>
                </select>
              </div>
              <div>
                <label className={LABEL_CLS}>รูปแบบตัวเลขเริ่มต้นบน A4/PDF</label>
                <select
                  disabled={!canEditProfile}
                  className={INPUT_CLS}
                  value={profile.defaultDigitMode}
                  onChange={(e) =>
                    setProfile({
                      ...profile,
                      defaultDigitMode: e.target.value === 'THAI' ? 'THAI' : 'ARABIC',
                    })
                  }
                >
                  <option value="ARABIC" className="bg-[#0a1128] text-white">
                    เลขอารบิก (1,250.00)
                  </option>
                  <option value="THAI" className="bg-[#0a1128] text-white">
                    เลขไทย TH Sarabun IT๙
                  </option>
                </select>
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-white/15 bg-[#0B1528]/60 p-4">
              <p className="text-sm font-semibold text-cyan-200">
                การเปิดเผยข้อมูลบนหน้าเว็บสาธารณะ (/a/{profile.slug})
              </p>
              <label className="flex cursor-pointer items-center gap-2.5 text-sm text-white">
                <input
                  type="checkbox"
                  disabled={!canEditProfile}
                  checked={profile.publicShowMemberCnt}
                  onChange={(e) =>
                    setProfile({ ...profile, publicShowMemberCnt: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#008080]"
                />
                แสดงจำนวนสมาชิกปัจจุบันให้บุคคลภายนอกเห็น
              </label>
              <label className="flex cursor-pointer items-center gap-2.5 text-sm text-white">
                <input
                  type="checkbox"
                  disabled={!canEditProfile}
                  checked={profile.publicShowFinanceSum}
                  onChange={(e) =>
                    setProfile({ ...profile, publicShowFinanceSum: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#008080]"
                />
                แสดงสรุปงบรายรับ–รายจ่ายโครงการล่าสุด (ค่าเริ่มต้นปิดไว้เพื่อความเป็นส่วนตัว)
              </label>
            </div>

            <div className="flex flex-wrap gap-3 text-xs">
              <Link
                href="/smartassociation/settings/documents"
                className={[
                  'rounded-lg border border-white/20 bg-[#0a1128]',
                  'px-3 py-2 text-cyan-200 hover:border-cyan-300',
                ].join(' ')}
              >
                ตั้งค่า Prefix เลขใบเสร็จ / ใบสำคัญ
              </Link>
              <Link
                href="/smartassociation/settings/roles"
                className={[
                  'rounded-lg border border-white/20 bg-[#0a1128]',
                  'px-3 py-2 text-cyan-200 hover:border-cyan-300',
                ].join(' ')}
              >
                จัดการสิทธิ์ผู้ใช้งาน (RBAC)
              </Link>
              <Link
                href="/smartassociation/finance/settings/accounts"
                className={[
                  'rounded-lg border border-white/20 bg-[#0a1128]',
                  'px-3 py-2 text-cyan-200 hover:border-cyan-300',
                ].join(' ')}
              >
                ตั้งค่าบัญชีธนาคาร & ผังกองทุน
              </Link>
            </div>
          </div>
        )}

        {/* Save Button per active tab */}
        <div className="mt-6 flex justify-end border-t border-white/15 pt-4">
          {tab === 'brand' && canEditBrandAndBoard && (
            <button
              type="button"
              disabled={isPending}
              onClick={saveBrand}
              className={SAVE_BTN_CLS}
              style={{ backgroundColor: brand.btnPrimary, color: btnTextColor }}
            >
              <Save className="h-4 w-4" />
              {isPending ? 'กำลังบันทึก...' : 'บันทึกโลโก้และธีม 6 สี'}
            </button>
          )}
          {tab === 'board' && canEditBrandAndBoard && (
            <button
              type="button"
              disabled={isPending}
              onClick={saveBoard}
              className={SAVE_BTN_CLS}
              style={{ backgroundColor: brand.btnPrimary, color: btnTextColor }}
            >
              <Save className="h-4 w-4" />
              {isPending ? 'กำลังบันทึก...' : 'บันทึกข้อมูลคณะกรรมการ'}
            </button>
          )}
          {(tab === 'org' || tab === 'contact' || tab === 'docs') && canEditProfile && (
            <button
              type="button"
              disabled={isPending}
              onClick={saveProfile}
              className={SAVE_BTN_CLS}
              style={{ backgroundColor: brand.btnPrimary, color: btnTextColor }}
            >
              <Save className="h-4 w-4" />
              {isPending ? 'กำลังบันทึก...' : 'บันทึกการตั้งค่า'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}