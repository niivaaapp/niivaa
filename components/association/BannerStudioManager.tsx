// components/association/BannerStudioManager.tsx
'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Lock,
  Pencil,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  deleteBannerAction,
  saveBannerAction,
  toggleBannerActiveAction,
  type BannerPayload,
} from '@/app/(association)/smartassociation/[slug]/settings/banners/actions';
import {
  BANNER_TEMPLATES,
  type AssocRole,
  type LogoBgMode,
} from '@/lib/association/theme-presets';
import { getReadableTextColor } from '@/lib/association/theme-utils';
import { uploadAssociationAsset } from '@/lib/association/image-compress';
import { LogoAvatar } from './LogoAvatar';

export interface BannerRow {
  id: string;
  display_zone: 'PUBLIC_HERO' | 'DASHBOARD_TOP' | 'BOTH';
  mode: 'UPLOAD_IMAGE' | 'STUDIO_TEMPLATE';
  template_key: string | null;
  title: string;
  subtitle: string | null;
  badge_text: string | null;
  image_url: string | null;
  mobile_image_url: string | null;
  object_position: string | null;
  overlay_opacity: number | string | null;
  event_id: string | null;
  cta_label: string | null;
  cta_url: string | null;
  start_at: string | null;
  end_at: string | null;
  priority: number;
  is_active: boolean;
}

export interface EventOption {
  id: string;
  title: string;
  event_type: string;
  start_date: string;
  end_date: string | null;
  location: string | null;
  status: string;
}

interface BannerStudioManagerProps {
  association: {
    id: string;
    slug: string;
    name_th: string;
    logo_url: string | null;
    logo_bg_mode: LogoBgMode;
  };
  theme: {
    bgPrimary: string;
    bgModal: string;
    borderAccent: string;
    btnPrimary: string;
  };
  banners: BannerRow[];
  events: EventOption[];
  role: AssocRole;
  serverNowISO: string;
}

const INPUT_CLS = [
  'h-10 w-full rounded-lg border border-white/20 px-3 text-sm text-white',
  'bg-[var(--assoc-bg,#0a1128)] placeholder:text-slate-400',
  'focus:border-[var(--assoc-border,#98FB98)] focus:outline-none',
  'disabled:cursor-not-allowed disabled:opacity-60',
].join(' ');

const LABEL_CLS = 'mb-1 block text-xs font-medium text-slate-200';

const ZONE_LABELS: Record<BannerRow['display_zone'], string> = {
  PUBLIC_HERO: 'หน้าเว็บสาธารณะ',
  DASHBOARD_TOP: 'บนแดชบอร์ด',
  BOTH: 'แสดงทั้ง 2 แห่ง',
};

const POSITION_OPTIONS = [
  { value: '50% 50%', label: 'กึ่งกลาง (Center)' },
  { value: '50% 20%', label: 'ชิดบน (Top)' },
  { value: '50% 80%', label: 'ชิดล่าง (Bottom)' },
  { value: '20% 50%', label: 'ชิดซ้าย (Left)' },
  { value: '80% 50%', label: 'ชิดขวา (Right)' },
] as const;

type ObjectPositionValue = (typeof POSITION_OPTIONS)[number]['value'];

function toBangkokInput(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const hour = map.hour === '24' ? '00' : map.hour;
  return `${map.year}-${map.month}-${map.day}T${hour}:${map.minute}`;
}

function formatThaiDateTime(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('th-TH', {
    timeZone: 'Asia/Bangkok',
    day: 'numeric',
    month: 'short',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatThaiDateShort(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00+07:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('th-TH', {
    timeZone: 'Asia/Bangkok',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function getScheduleBadge(b: BannerRow, nowMs: number) {
  if (!b.is_active) {
    return {
      label: 'ปิดใช้งาน',
      cls: 'border-slate-500/60 bg-slate-700/40 text-slate-300',
    };
  }
  if (b.start_at && new Date(b.start_at).getTime() > nowMs) {
    return {
      label: 'รอถึงเวลาแสดง',
      cls: 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200',
    };
  }
  if (b.end_at && new Date(b.end_at).getTime() < nowMs) {
    return {
      label: 'หมดช่วงเวลาแล้ว',
      cls: 'border-amber-400/60 bg-amber-500/15 text-amber-200',
    };
  }
  return {
    label: 'กำลังแสดงผล',
    cls: 'border-[#98FB98]/70 bg-[#008080]/30 text-[#98FB98]',
  };
}

function safePosition(pos?: string | null): ObjectPositionValue {
  const match = POSITION_OPTIONS.find((p) => p.value === pos);
  return match ? match.value : '50% 50%';
}

function makeBlankForm(associationId: string, slug: string): BannerPayload {
  const tpl = BANNER_TEMPLATES[0];
  return {
    associationId,
    bannerId: '',
    displayZone: 'BOTH',
    mode: 'STUDIO_TEMPLATE',
    templateKey: tpl.key,
    title: tpl.defaultTitle,
    subtitle: tpl.defaultSubtitle,
    badgeText: tpl.defaultBadge,
    imageUrl: '',
    mobileImageUrl: '',
    objectPosition: '50% 50%',
    overlayOpacity: 0.45,
    eventId: '',
    ctaLabel: tpl.defaultCta,
    ctaUrl: `/a/${slug}/register`,
    startAt: '',
    endAt: '',
    priority: 10,
    isActive: true,
  };
}

export function BannerStudioManager({
  association,
  theme,
  banners,
  events,
  role,
  serverNowISO,
}: BannerStudioManagerProps) {
  const router = useRouter();
  const canEdit = ['ADMIN', 'PRESIDENT', 'SECRETARY'].includes(role);
  const btnText = getReadableTextColor(theme.btnPrimary);
  const nowMs = new Date(serverNowISO).getTime();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<BannerPayload>(() =>
    makeBlankForm(association.id, association.slug)
  );
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [uploadingField, setUploadingField] = useState<
    'imageUrl' | 'mobileImageUrl' | null
  >(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function openCreate() {
    setForm(makeBlankForm(association.id, association.slug));
    setEditingId('new');
    setMessage(null);
  }

  function openEdit(b: BannerRow) {
    setForm({
      associationId: association.id,
      bannerId: b.id,
      displayZone: b.display_zone,
      mode: b.mode,
      templateKey: b.template_key ?? 'welcome-default',
      title: b.title,
      subtitle: b.subtitle ?? '',
      badgeText: b.badge_text ?? '',
      imageUrl: b.image_url ?? '',
      mobileImageUrl: b.mobile_image_url ?? '',
      objectPosition: safePosition(b.object_position),
      overlayOpacity: Number(b.overlay_opacity ?? 0.45),
      eventId: b.event_id ?? '',
      ctaLabel: b.cta_label ?? '',
      ctaUrl: b.cta_url ?? '',
      startAt: toBangkokInput(b.start_at),
      endAt: toBangkokInput(b.end_at),
      priority: b.priority ?? 10,
      isActive: b.is_active,
    });
    setEditingId(b.id);
    setMessage(null);
  }

  function applyTemplate(templateKey: string) {
    const tpl = BANNER_TEMPLATES.find((t) => t.key === templateKey);
    if (!tpl) return;
    setForm((prev) => ({
      ...prev,
      templateKey: tpl.key,
      badgeText: tpl.defaultBadge,
      title: tpl.defaultTitle,
      subtitle: tpl.defaultSubtitle,
      ctaLabel: tpl.defaultCta,
    }));
  }

  function applyEvent(eventId: string) {
    const ev = events.find((e) => e.id === eventId);
    if (!ev) {
      setForm((prev) => ({ ...prev, eventId: '' }));
      return;
    }
    const dateText = ev.end_date
      ? `${formatThaiDateShort(ev.start_date)} – ${formatThaiDateShort(ev.end_date)}`
      : formatThaiDateShort(ev.start_date);
    const subParts = [dateText, ev.location].filter(Boolean);
    setForm((prev) => ({
      ...prev,
      eventId: ev.id,
      badgeText: ev.event_type,
      title: ev.title,
      subtitle: subParts.join(' • '),
      ctaLabel: 'ดูรายละเอียดกิจกรรม',
      ctaUrl: `/a/${association.slug}#events`,
    }));
  }

  async function handleUpload(
    file: File | undefined,
    field: 'imageUrl' | 'mobileImageUrl'
  ) {
    if (!file) return;
    setUploadingField(field);
    setMessage(null);
    const res = await uploadAssociationAsset(association.id, file, 'banner');
    setUploadingField(null);
    if (res.error) {
      setMessage({ type: 'err', text: res.error });
      return;
    }
    setForm((prev) => ({ ...prev, [field]: res.url }));
  }

  function handleSave() {
    setMessage(null);
    startTransition(async () => {
      const res = await saveBannerAction(form);
      if (!res.ok) {
        setMessage({ type: 'err', text: res.error });
        return;
      }
      setMessage({
        type: 'ok',
        text: form.bannerId
          ? 'อัปเดตแบนเนอร์เรียบร้อยแล้ว'
          : 'สร้างแบนเนอร์ใหม่เรียบร้อยแล้ว',
      });
      setEditingId(null);
      router.refresh();
    });
  }

  function handleToggleActive(b: BannerRow) {
    setMessage(null);
    startTransition(async () => {
      const res = await toggleBannerActiveAction({
        associationId: association.id,
        bannerId: b.id,
        isActive: !b.is_active,
      });
      if (!res.ok) {
        setMessage({ type: 'err', text: res.error });
        return;
      }
      setMessage({
        type: 'ok',
        text: !b.is_active ? 'เปิดใช้งานแบนเนอร์แล้ว' : 'ปิดการแสดงผลแบนเนอร์แล้ว',
      });
      router.refresh();
    });
  }

  function handleDelete(bannerId: string) {
    setMessage(null);
    startTransition(async () => {
      const res = await deleteBannerAction({
        associationId: association.id,
        bannerId,
      });
      if (!res.ok) {
        setMessage({ type: 'err', text: res.error });
        return;
      }
      setConfirmDeleteId(null);
      if (editingId === bannerId) setEditingId(null);
      setMessage({ type: 'ok', text: 'ลบแบนเนอร์เรียบร้อยแล้ว' });
      router.refresh();
    });
  }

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
            src={association.logo_url}
            alt={association.name_th}
            mode={association.logo_bg_mode}
            sizeClass="h-12 w-12"
          />
          <div>
            <h1 className="text-xl font-bold text-white">Banner Studio</h1>
            <p className="text-xs text-slate-300">
              จัดการแบนเนอร์ตามช่วงกิจกรรม • {association.name_th}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/smartassociation/${association.slug}/settings/profile`}
            className={[
              'inline-flex items-center gap-1.5 rounded-lg border border-white/20',
              'px-3 py-1.5 text-xs font-medium text-white',
              'hover:border-[var(--assoc-border,#98FB98)]',
            ].join(' ')}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            กลับหน้าตั้งค่า
          </Link>
          <Link
            href={`/a/${association.slug}`}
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
          {canEdit && (
            <button
              type="button"
              onClick={openCreate}
              className={[
                'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5',
                'text-xs font-semibold shadow hover:brightness-110',
              ].join(' ')}
              style={{ backgroundColor: theme.btnPrimary, color: btnText }}
            >
              <Plus className="h-3.5 w-3.5" />
              สร้างแบนเนอร์ใหม่
            </button>
          )}
        </div>
      </div>

      {!canEdit && (
        <div
          className={[
            'flex items-center gap-2 rounded-xl border border-amber-400/50',
            'bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200',
          ].join(' ')}
        >
          <Lock className="h-4 w-4 shrink-0" />
          บทบาทปัจจุบัน ({role}) สามารถดูรายการแบนเนอร์ได้อย่างเดียว ไม่สามารถเพิ่มหรือแก้ไขได้
        </div>
      )}

      {message && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            message.type === 'ok'
              ? 'border-[#98FB98]/70 bg-[#008080]/20 text-[#98FB98]'
              : 'border-amber-400/70 bg-amber-500/15 text-amber-200'
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Editor Panel */}
      {editingId !== null && canEdit && (
        <section
          className={[
            'space-y-5 rounded-2xl border p-5 sm:p-6',
            'border-[var(--assoc-border,#98FB98)]/60 bg-[var(--assoc-modal,#002B49)]',
          ].join(' ')}
        >
          <div className="flex items-center justify-between gap-3 border-b border-white/15 pb-3">
            <h2 className="text-base font-bold text-white">
              {editingId === 'new' ? 'สร้างแบนเนอร์ใหม่' : 'แก้ไขแบนเนอร์'}
            </h2>
            <button
              type="button"
              onClick={() => setEditingId(null)}
              className="rounded-lg border border-white/15 p-1.5 text-slate-300 hover:text-white"
              aria-label="ปิดฟอร์ม"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Mode Toggle */}
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['STUDIO_TEMPLATE', 'Banner Studio Template', Sparkles],
                ['UPLOAD_IMAGE', 'นำเข้าภาพสำเร็จรูป (1600×400 px)', ImageIcon],
              ] as const
            ).map(([mode, label, Icon]) => {
              const active = form.mode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, mode }))}
                  className={[
                    'inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-semibold transition sm:text-sm',
                    active
                      ? 'border-[var(--assoc-border,#98FB98)] bg-[var(--assoc-btn,#008080)]/50 text-white'
                      : 'border-white/15 bg-[#0B1528]/60 text-slate-300 hover:border-cyan-300/60',
                  ].join(' ')}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </button>
              );
            })}
          </div>

          {/* Template Picker */}
          {form.mode === 'STUDIO_TEMPLATE' && (
            <div className="space-y-2">
              <p className={LABEL_CLS}>เลือกแม่แบบข้อความตามช่วงกิจกรรม</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                {BANNER_TEMPLATES.map((tpl) => {
                  const active = form.templateKey === tpl.key;
                  return (
                    <button
                      key={tpl.key}
                      type="button"
                      onClick={() => applyTemplate(tpl.key)}
                      className={[
                        'rounded-xl border p-2.5 text-left text-xs transition',
                        active
                          ? 'border-[var(--assoc-border,#98FB98)] bg-[var(--assoc-bg,#0a1128)] text-white'
                          : 'border-white/15 bg-[#0B1528]/60 text-slate-300 hover:border-cyan-300/60',
                      ].join(' ')}
                    >
                      {tpl.labelTh}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Image Upload Fields */}
          {form.mode === 'UPLOAD_IMAGE' && (
            <div
              className={[
                'grid grid-cols-1 gap-4 rounded-xl border border-white/15',
                'bg-[#0B1528]/60 p-4 sm:grid-cols-2',
              ].join(' ')}
            >
              <div className="sm:col-span-2">
                <label className={LABEL_CLS}>
                  URL ภาพแบนเนอร์หลัก (แนะนำ 1600×400 px หรือ 4:1) *
                </label>
                <div className="flex gap-2">
                  <input
                    className={INPUT_CLS}
                    value={form.imageUrl}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, imageUrl: e.target.value }))
                    }
                    placeholder="https://cdn.niivaa.com/banners/..."
                  />
                  <label
                    className={[
                      'flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg',
                      'border border-cyan-300/60 bg-[#008080]/30 px-3 text-xs font-medium text-white',
                    ].join(' ')}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {uploadingField === 'imageUrl' ? 'กำลังส่ง...' : 'อัปโหลด'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => handleUpload(e.target.files?.[0], 'imageUrl')}
                    />
                  </label>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  หากยังไม่ได้เปิดใช้ /api/association/upload (Cloudflare R2) สามารถวางลิงก์ภาพโดยตรงได้ทันที
                </p>
              </div>

              <div>
                <label className={LABEL_CLS}>
                  URL ภาพสำหรับมือถือ (ไม่บังคับ, แนะนำ 1080×540 px)
                </label>
                <input
                  className={INPUT_CLS}
                  value={form.mobileImageUrl}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, mobileImageUrl: e.target.value }))
                  }
                  placeholder="https://..."
                />
              </div>

              <div>
                <label className={LABEL_CLS}>ตำแหน่งโฟกัสภาพ (object-position)</label>
                <select
                  className={INPUT_CLS}
                  value={form.objectPosition}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      objectPosition: safePosition(e.target.value),
                    }))
                  }
                >
                  {POSITION_OPTIONS.map((p) => (
                    <option key={p.value} value={p.value} className="bg-[#0a1128] text-white">
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className={LABEL_CLS}>
                  ความเข้มพื้นหลังทึบทับภาพ: {Math.round(form.overlayOpacity * 100)}%
                </label>
                <input
                  type="range"
                  min={0}
                  max={0.9}
                  step={0.05}
                  value={form.overlayOpacity}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      overlayOpacity: Number(e.target.value),
                    }))
                  }
                  className="w-full accent-[#008080]"
                />
              </div>
            </div>
          )}

          {/* Core Content Fields */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {events.length > 0 && (
              <div className="sm:col-span-2">
                <label className={LABEL_CLS}>
                  ดึงข้อมูลจากกิจกรรมที่สร้างไว้ (ไม่บังคับ)
                </label>
                <select
                  className={INPUT_CLS}
                  value={form.eventId}
                  onChange={(e) => applyEvent(e.target.value)}
                >
                  <option value="" className="bg-[#0a1128] text-white">
                    — ไม่ผูกกับกิจกรรมเฉพาะ —
                  </option>
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id} className="bg-[#0a1128] text-white">
                      [{ev.event_type}] {ev.title} ({formatThaiDateShort(ev.start_date)})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className={LABEL_CLS}>ตำแหน่งแสดงผล</label>
              <select
                className={INPUT_CLS}
                value={form.displayZone}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    displayZone: e.target.value as BannerRow['display_zone'],
                  }))
                }
              >
                <option value="BOTH" className="bg-[#0a1128] text-white">
                  แสดงทั้งหน้าเว็บสาธารณะและแดชบอร์ด
                </option>
                <option value="PUBLIC_HERO" className="bg-[#0a1128] text-white">
                  เฉพาะหน้าเว็บสาธารณะ (/a/{association.slug})
                </option>
                <option value="DASHBOARD_TOP" className="bg-[#0a1128] text-white">
                  เฉพาะส่วนบนแดชบอร์ดหลังบ้าน
                </option>
              </select>
            </div>

            <div>
              <label className={LABEL_CLS}>
                ลำดับความสำคัญ (เลขน้อยแสดงก่อน เช่น 1, 10)
              </label>
              <input
                type="number"
                min={0}
                max={999}
                className={INPUT_CLS}
                value={form.priority}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    priority: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
              />
            </div>

            <div>
              <label className={LABEL_CLS}>ป้ายข้อความ (Badge)</label>
              <input
                className={INPUT_CLS}
                value={form.badgeText}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, badgeText: e.target.value }))
                }
                placeholder="เช่น ประชุมใหญ่สามัญประจำปี 2569"
              />
            </div>

            <div>
              <label className={LABEL_CLS}>ข้อความปุ่ม CTA</label>
              <input
                className={INPUT_CLS}
                value={form.ctaLabel}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, ctaLabel: e.target.value }))
                }
                placeholder="เช่น ลงทะเบียนเข้าร่วม"
              />
            </div>

            <div className="sm:col-span-2">
              <label className={LABEL_CLS}>หัวข้อหลักแบนเนอร์ *</label>
              <input
                className={INPUT_CLS}
                value={form.title}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, title: e.target.value }))
                }
              />
            </div>

            <div className="sm:col-span-2">
              <label className={LABEL_CLS}>คำโปรยรอง</label>
              <input
                className={INPUT_CLS}
                value={form.subtitle}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, subtitle: e.target.value }))
                }
              />
            </div>

            <div className="sm:col-span-2">
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-medium text-slate-200">
                  ลิงก์ปลายทางของปุ่ม CTA
                </label>
                <div className="flex flex-wrap gap-2 text-[11px]">
                  {[
                    ['กิจกรรม', `/a/${association.slug}#events`],
                    ['ติดต่อเรา', `/a/${association.slug}#contact`],
                    ['สมัครสมาชิก', `/a/${association.slug}/register`],
                  ].map(([txt, url]) => (
                    <button
                      key={txt}
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, ctaUrl: url }))}
                      className="text-cyan-300 underline hover:text-[#98FB98]"
                    >
                      {txt}
                    </button>
                  ))}
                </div>
              </div>
              <input
                className={INPUT_CLS}
                value={form.ctaUrl}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, ctaUrl: e.target.value }))
                }
                placeholder="/a/your-slug#events หรือ https://..."
              />
            </div>

            <div>
              <label className={LABEL_CLS}>
                เริ่มแสดงผล (เวลาประเทศไทย — เว้นว่างเพื่อแสดงทันที)
              </label>
              <input
                type="datetime-local"
                className={INPUT_CLS}
                value={form.startAt}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, startAt: e.target.value }))
                }
              />
            </div>

            <div>
              <label className={LABEL_CLS}>
                สิ้นสุดการแสดงผล (เวลาประเทศไทย — เว้นว่างเพื่อไม่หมดอายุ)
              </label>
              <input
                type="datetime-local"
                className={INPUT_CLS}
                value={form.endAt}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, endAt: e.target.value }))
                }
              />
            </div>

            <div className="sm:col-span-2">
              <label className="flex cursor-pointer items-center gap-2.5 text-sm text-white">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, isActive: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[#008080]"
                />
                เปิดใช้งานแบนเนอร์นี้
              </label>
            </div>
          </div>

          {/* Live Preview */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-300">
              ตัวอย่างการแสดงผลจริงบนหน้าเว็บสาธารณะ
            </p>
            <div
              className="relative overflow-hidden rounded-2xl border p-6 shadow-xl sm:p-8"
              style={{
                backgroundColor: theme.bgModal,
                borderColor: theme.borderAccent,
              }}
            >
              {form.mode === 'UPLOAD_IMAGE' && form.imageUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={form.imageUrl}
                  alt="Preview"
                  className="absolute inset-0 h-full w-full object-cover"
                  style={{ objectPosition: form.objectPosition }}
                />
              )}
              <div
                className="absolute inset-0"
                style={{
                  background:
                    form.mode === 'UPLOAD_IMAGE' && form.imageUrl
                      ? `rgba(10, 17, 40, ${form.overlayOpacity})`
                      : `linear-gradient(125deg, ${theme.bgModal} 0%, ${theme.bgPrimary} 100%)`,
                }}
              />
              <div className="relative z-10 flex flex-wrap items-end justify-between gap-4">
                <div className="max-w-xl space-y-2">
                  {form.badgeText && (
                    <span
                      className="inline-block rounded-full border px-3 py-0.5 text-xs font-medium"
                      style={{
                        borderColor: theme.borderAccent,
                        color: theme.borderAccent,
                      }}
                    >
                      {form.badgeText}
                    </span>
                  )}
                  <h3 className="text-xl font-bold text-white sm:text-2xl">
                    {form.title || 'หัวข้อแบนเนอร์'}
                  </h3>
                  {form.subtitle && (
                    <p className="text-xs text-slate-200 sm:text-sm">
                      {form.subtitle}
                    </p>
                  )}
                </div>
                {form.ctaLabel && (
                  <span
                    aria-hidden="true"
                    className="select-none rounded-xl px-4 py-2.5 text-sm font-semibold shadow"
                    style={{ backgroundColor: theme.btnPrimary, color: btnText }}
                  >
                    {form.ctaLabel}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-2.5 border-t border-white/15 pt-4">
            <button
              type="button"
              disabled={isPending}
              onClick={() => setEditingId(null)}
              className="rounded-xl border border-white/20 px-4 py-2 text-sm text-white hover:border-cyan-300"
            >
              ยกเลิก
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={handleSave}
              className={[
                'inline-flex items-center gap-2 rounded-xl px-5 py-2 text-sm',
                'font-semibold shadow hover:brightness-110 disabled:opacity-60',
              ].join(' ')}
              style={{ backgroundColor: theme.btnPrimary, color: btnText }}
            >
              <Save className="h-4 w-4" />
              {isPending ? 'กำลังบันทึก...' : 'บันทึกแบนเนอร์'}
            </button>
          </div>
        </section>
      )}

      {/* Banners List */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-white">
            แบนเนอร์ทั้งหมด ({banners.length})
          </h2>
          <p className="text-xs text-slate-300">
            หน้าเว็บสาธารณะจะแสดงแบนเนอร์ที่เปิดใช้งานและอยู่ในช่วงเวลา โดยเรียงตามลำดับเลขน้อยสุดก่อน
          </p>
        </div>

        {banners.length === 0 ? (
          <div
            className={[
              'rounded-2xl border border-dashed border-white/25 p-10 text-center',
              'bg-[var(--assoc-modal,#002B49)]/60',
            ].join(' ')}
          >
            <ImageIcon className="mx-auto h-8 w-8 text-slate-400" />
            <p className="mt-3 text-sm text-slate-200">ยังไม่มีแบนเนอร์สำหรับสมาคมนี้</p>
            {canEdit && (
              <button
                type="button"
                onClick={openCreate}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold shadow"
                style={{ backgroundColor: theme.btnPrimary, color: btnText }}
              >
                <Plus className="h-4 w-4" />
                สร้างแบนเนอร์แรก
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {banners.map((b) => {
              const badge = getScheduleBadge(b, nowMs);
              const confirming = confirmDeleteId === b.id;
              return (
                <article
                  key={b.id}
                  className={[
                    'flex flex-col gap-4 rounded-2xl border border-white/15 p-4',
                    'bg-[var(--assoc-modal,#002B49)]/85 sm:flex-row sm:items-center',
                  ].join(' ')}
                >
                  {/* Thumbnail Preview */}
                  <div
                    className="relative h-24 w-full shrink-0 overflow-hidden rounded-xl border sm:w-52"
                    style={{
                      backgroundColor: theme.bgPrimary,
                      borderColor: `${theme.borderAccent}66`,
                    }}
                  >
                    {b.mode === 'UPLOAD_IMAGE' && b.image_url && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={b.image_url}
                        alt={b.title}
                        className="absolute inset-0 h-full w-full object-cover"
                        style={{ objectPosition: b.object_position || '50% 50%' }}
                      />
                    )}
                    <div
                      className="absolute inset-0"
                      style={{
                        background:
                          b.mode === 'UPLOAD_IMAGE' && b.image_url
                            ? `rgba(10, 17, 40, ${Number(b.overlay_opacity ?? 0.45)})`
                            : `linear-gradient(125deg, ${theme.bgModal} 0%, ${theme.bgPrimary} 100%)`,
                      }}
                    />
                    <div className="relative z-10 flex h-full flex-col justify-end p-2.5">
                      {b.badge_text && (
                        <span
                          className="mb-1 w-fit rounded-full border px-2 py-0.5 text-[10px] font-medium"
                          style={{
                            borderColor: theme.borderAccent,
                            color: theme.borderAccent,
                          }}
                        >
                          {b.badge_text}
                        </span>
                      )}
                      <p className="line-clamp-2 text-xs font-semibold text-white">
                        {b.title}
                      </p>
                    </div>
                  </div>

                  {/* Metadata */}
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${badge.cls}`}
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        {badge.label}
                      </span>
                      <span className="rounded-full border border-white/20 px-2 py-0.5 text-[11px] text-slate-200">
                        ลำดับ {b.priority}
                      </span>
                      <span className="rounded-full border border-white/20 px-2 py-0.5 text-[11px] text-cyan-200">
                        {ZONE_LABELS[b.display_zone]}
                      </span>
                      <span className="rounded-full border border-white/20 px-2 py-0.5 text-[11px] text-slate-300">
                        {b.mode === 'STUDIO_TEMPLATE' ? 'Studio Template' : 'ภาพอัปโหลด'}
                      </span>
                    </div>

                    <h3 className="truncate text-sm font-bold text-white">{b.title}</h3>
                    {b.subtitle && (
                      <p className="line-clamp-1 text-xs text-slate-300">{b.subtitle}</p>
                    )}

                    <div className="flex flex-wrap gap-3 pt-1 text-[11px] text-slate-300">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {b.start_at || b.end_at
                          ? `${formatThaiDateTime(b.start_at) || 'เริ่มทันที'} – ${
                              formatThaiDateTime(b.end_at) || 'ไม่หมดอายุ'
                            }`
                          : 'แสดงตลอดเวลา (ไม่จำกัดช่วง)'}
                      </span>
                      {b.cta_label && (
                        <span className="inline-flex items-center gap-1 text-cyan-200">
                          <Calendar className="h-3 w-3" />
                          ปุ่ม: {b.cta_label}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Row Actions */}
                  {canEdit && (
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleToggleActive(b)}
                        title={b.is_active ? 'ปิดการแสดงผล' : 'เปิดการแสดงผล'}
                        className={[
                          'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5',
                          'text-xs font-medium transition disabled:opacity-50',
                          b.is_active
                            ? 'border-cyan-300/60 bg-cyan-500/10 text-cyan-200 hover:bg-cyan-500/20'
                            : 'border-[#98FB98]/60 bg-[#008080]/20 text-[#98FB98] hover:bg-[#008080]/40',
                        ].join(' ')}
                      >
                        {b.is_active ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                        {b.is_active ? 'ซ่อน' : 'เปิด'}
                      </button>

                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => openEdit(b)}
                        className={[
                          'inline-flex items-center gap-1 rounded-lg border border-white/20',
                          'px-2.5 py-1.5 text-xs text-white hover:border-[var(--assoc-border,#98FB98)]',
                        ].join(' ')}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        แก้ไข
                      </button>

                      {confirming ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleDelete(b.id)}
                            className={[
                              'rounded-lg border border-amber-400 bg-amber-500/25',
                              'px-2.5 py-1.5 text-xs font-semibold text-amber-200',
                            ].join(' ')}
                          >
                            ยืนยันลบ
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-lg border border-white/20 px-2 py-1.5 text-xs text-slate-300"
                          >
                            ยกเลิก
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => setConfirmDeleteId(b.id)}
                          className={[
                            'inline-flex items-center gap-1 rounded-lg border border-amber-400/50',
                            'px-2.5 py-1.5 text-xs text-amber-200 hover:bg-amber-500/15',
                          ].join(' ')}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          ลบ
                        </button>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}