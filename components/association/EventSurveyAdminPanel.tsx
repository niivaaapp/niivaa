// components/association/EventSurveyAdminPanel.tsx
'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import {
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  MessageSquare,
  Printer,
  Save,
  Settings2,
  Users,
} from 'lucide-react';
import { NiiVaaWatermarkFooter } from './NiiVaaWatermarkFooter';
import { SurveySummaryPopup } from './SurveySummaryPopup';
import {
  replySurveyMessageAction,
  saveEventSurveySettingsAction,
} from '@/lib/association/survey-actions';
import type {
  SurveyConfig,
  SurveyResponseDTO,
  SurveySummaryStats,
} from '@/lib/association/survey-types';

type TabKey = 'settings' | 'responses';

interface InitialSurveyState {
  exists: boolean;
  title: string;
  description: string;
  announcementText: string;
  bannerUrl: string;
  contactLineUrl: string;
  contactPhone: string;
  accessMode: 'PIN_ONLY' | 'EMAIL_ONLY' | 'PIN_OR_EMAIL';
  pinEnabled: boolean;
  hasPin: boolean;
  allowUndecided: boolean;
  allowSelfEdit: boolean;
  showPublicSummary: boolean;
  isOpen: boolean;
  deadlineDate: string;
  config: SurveyConfig;
}

interface Props {
  slug: string;
  eventId: string;
  associationName: string;
  eventTitle: string;
  initial: InitialSurveyState;
  responses: SurveyResponseDTO[];
  summary: SurveySummaryStats;
}

export function EventSurveyAdminPanel({
  slug,
  eventId,
  associationName,
  eventTitle,
  initial,
  responses,
  summary,
}: Props) {
  const [tab, setTab] = useState<TabKey>('settings');
  const [isPending, startTransition] = useTransition();
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);
  const [copied, setCopied] = useState(false);

  // Settings form state
  const [title, setTitle] = useState(initial.title);
  const [description, setDescription] = useState(initial.description);
  const [announcementText, setAnnouncementText] = useState(initial.announcementText);
  const [bannerUrl, setBannerUrl] = useState(initial.bannerUrl);
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [contactLineUrl, setContactLineUrl] = useState(initial.contactLineUrl);
  const [contactPhone, setContactPhone] = useState(initial.contactPhone);
  const [accessMode, setAccessMode] = useState(initial.accessMode);
  const [pinEnabled, setPinEnabled] = useState(initial.pinEnabled);
  const [newPin, setNewPin] = useState('');
  const [allowUndecided, setAllowUndecided] = useState(initial.allowUndecided);
  const [allowSelfEdit, setAllowSelfEdit] = useState(initial.allowSelfEdit);
  const [showPublicSummary, setShowPublicSummary] = useState(initial.showPublicSummary);
  const [isOpen, setIsOpen] = useState(initial.isOpen);
  const [deadlineDate, setDeadlineDate] = useState(initial.deadlineDate);

  // Flexible config flags
  const [allowCompanions, setAllowCompanions] = useState(initial.config.allow_companions);
  const [maxCompanions, setMaxCompanions] = useState(initial.config.max_companions);
  const [collectFee, setCollectFee] = useState(initial.config.collect_fee);
  const [companionFee, setCompanionFee] = useState(initial.config.companion_fee);
  const [surveyTravel, setSurveyTravel] = useState(initial.config.survey_travel);
  const [pickupText, setPickupText] = useState(initial.config.travel_pickup_points.join('\n'));
  const [surveyHotel, setSurveyHotel] = useState(initial.config.survey_hotel);
  const [surveyShirt, setSurveyShirt] = useState(initial.config.survey_shirt);
  const [shirtSizesText, setShirtSizesText] = useState(initial.config.shirt_sizes.join(','));

  // 1-to-1 reply state
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const publicHref = `/a/${encodeURIComponent(slug)}/events/${encodeURIComponent(eventId)}/survey`;
  const printHref = `/smartassociation/${encodeURIComponent(slug)}/print/event-survey/${encodeURIComponent(eventId)}`;

  function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setToast(null);
    const fd = new FormData();
    fd.set('title', title);
    fd.set('description', description);
    fd.set('announcementText', announcementText);
    fd.set('bannerUrl', bannerUrl);
    fd.set('contactLineUrl', contactLineUrl);
    fd.set('contactPhone', contactPhone);
    fd.set('accessMode', accessMode);
    fd.set('pinEnabled', String(pinEnabled));
    fd.set('newPin', newPin);
    fd.set('allowUndecided', String(allowUndecided));
    fd.set('allowSelfEdit', String(allowSelfEdit));
    fd.set('showPublicSummary', String(showPublicSummary));
    fd.set('isOpen', String(isOpen));
    fd.set('deadlineDate', deadlineDate);
    if (bannerFile) fd.set('bannerFile', bannerFile);

    const cfg: SurveyConfig = {
      allow_companions: allowCompanions,
      max_companions: maxCompanions,
      collect_fee: collectFee,
      companion_fee: companionFee,
      survey_travel: surveyTravel,
      travel_pickup_points: pickupText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      survey_hotel: surveyHotel,
      survey_shirt: surveyShirt,
      shirt_sizes: shirtSizesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      extra_questions: initial.config.extra_questions ?? [],
    };
    fd.set('configJson', JSON.stringify(cfg));

    startTransition(async () => {
      const res = await saveEventSurveySettingsAction(slug, eventId, fd);
      if (!res.ok) {
        setToast({ ok: false, text: res.error ?? 'บันทึกไม่สำเร็จ' });
        return;
      }
      if (res.bannerUrl !== undefined) setBannerUrl(res.bannerUrl ?? '');
      setBannerFile(null);
      setNewPin('');
      setToast({ ok: true, text: 'บันทึกการตั้งค่าแบบสำรวจเรียบร้อยแล้ว' });
    });
  }

  async function handleExportExcel() {
    const XLSX = await import('xlsx');
    const rows = responses.map((r, i) => ({
      ที่: i + 1,
      เลขสมาชิก: r.member_no ?? '',
      ชื่อสกุลสมาชิก: r.member_name,
      เพศสมาชิก: r.member_gender === 'M' ? 'ชาย' : r.member_gender === 'F' ? 'หญิง' : '',
      สถานะ:
        r.attendance_status === 'ATTENDING'
          ? 'เข้าร่วม'
          : r.attendance_status === 'NOT_ATTENDING'
            ? 'ไม่เข้าร่วม'
            : 'ยังไม่แน่ใจ',
      การเดินทาง: r.travel_mode ?? '',
      จุดขึ้นรถ: r.travel_pickup_point ?? '',
      กลุ่มร่วมรถ: r.carpool_group_note ?? '',
      จองโรงแรม: r.hotel_needed ? 'ต้องการ' : '',
      รูปแบบห้อง: r.room_type ?? '',
      คู่พัก: r.roommate_name ?? '',
      หมายเหตุห้อง: r.roommate_note ?? '',
      ไซส์เสื้อสมาชิก: r.shirt_size ?? '',
      จำนวนผู้ติดตาม: r.companions.length,
      รายชื่อผู้ติดตาม: r.companions
        .map((c) => `${c.full_name}${c.shirt_size ? `(${c.shirt_size})` : ''}`)
        .join(', '),
      ค่าใช้จ่ายโดยประมาณ: r.estimated_fee,
      หมายเหตุสมาชิก: r.member_note ?? '',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'survey_responses');
    XLSX.writeFile(wb, `event-survey-${slug}-${eventId.slice(0, 8)}.xlsx`);
  }

  function handleCopyPublicLink() {
    const fullUrl = `${window.location.origin}${publicHref}`;
    void navigator.clipboard.writeText(fullUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

 const inputCls =
    'h-10 w-full rounded-lg border border-white/20 bg-[#0a1128] px-3 text-sm text-white placeholder:text-slate-400 [color-scheme:dark] focus:border-[#98FB98] focus:outline-none';
  const msgCount = responses.reduce((acc, r) => acc + r.messages.length, 0);

  return (
    <div className="space-y-5 text-white">

 
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/15 bg-[#002B49] p-4">
        <div>
          <p className="text-xs text-cyan-200">{associationName}</p>
          <h1 className="text-lg font-bold text-white">ตั้งค่าแบบสำรวจกิจกรรม: {eventTitle}</h1>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <button
            type="button"
            onClick={() => setSummaryOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#f59e0b] bg-[#0d3b43] px-3 py-1.5 font-bold text-amber-100"
          >
            <Users className="h-3.5 w-3.5 text-[#fcd34d]" />
            สรุปยอด ({summary.attendingGrand.total})
          </button>
          <button
            type="button"
            onClick={handleCopyPublicLink}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 px-3 py-1.5 text-white hover:border-[#98FB98]"
          >
            <Copy className="h-3.5 w-3.5" />
            {copied ? 'คัดลอกแล้ว' : 'คัดลอกลิงก์ส่ง LINE'}
          </button>
          <Link
            href={publicHref}
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-300/60 bg-cyan-500/10 px-3 py-1.5 text-cyan-100"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            ดูหน้าแบบสำรวจ
          </Link>
          <Link
            href={printHref}
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/60 bg-emerald-500/15 px-3 py-1.5 text-emerald-100"
          >
            <Printer className="h-3.5 w-3.5" />
            พิมพ์ A4
          </Link>
        </div>
      </div>

      {toast && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-sm ${toast.ok
              ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-100'
              : 'border-amber-400/60 bg-amber-500/15 text-amber-100'
            }`}
        >
          {toast.text}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-white/15 pb-2 text-xs">
        <button
          type="button"
          onClick={() => setTab('settings')}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 font-semibold ${tab === 'settings'
              ?
              // แท็บที่เลือก (Active)
              'border-2 border-[var(--assoc-border,#98FB98)] bg-[#002B49] text-white shadow-md'

              : // แท็บที่ไม่ได้เลือก (Inactive)
              'border border-white/25 bg-[#0a1128]/90 text-slate-100 hover:bg-[#0a1128]'
            }`}
        >
          <Settings2 className="h-4 w-4" /> ตั้งค่าหัวข้อ & PIN 4 หลัก
        </button>
        <button
          type="button"
          onClick={() => setTab('responses')}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 font-semibold ${tab === 'responses'
              ? 'border-[#98FB98] bg-white/15 text-white'
              : 'border-transparent text-slate-300 hover:bg-white/5'
            }`}
        >
          <MessageSquare className="h-4 w-4" /> ผู้ตอบ & ข้อความส่วนตัว ({responses.length} คำตอบ / {msgCount} ข้อความ)
        </button>
      </div>

      {tab === 'settings' ? (
        <form onSubmit={handleSaveSettings} className="grid gap-5 lg:grid-cols-12">
          <div className="space-y-4 rounded-2xl border border-white/15 bg-[#002B49] p-5 lg:col-span-7">
            <h2 className="text-sm font-bold text-white">ข้อมูลหัวแบบสำรวจและแบนเนอร์</h2>
            <div>
              <label className="mb-1 block text-xs text-slate-200">หัวข้อการสำรวจ *</label>
              <input required className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-200">คำอธิบายรายละเอียดกิจกรรม</label>
              <textarea
                rows={3}
                className="w-full rounded-lg border border-white/20 bg-[#0a1128] px-3 py-2 text-sm text-white focus:border-[#98FB98] focus:outline-none"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-200">
                กล่องประกาศปักหมุด (แสดงใต้แบนเนอร์ทางเดียว)
              </label>
              <input
                className={inputCls}
                value={announcementText}
                onChange={(e) => setAnnouncementText(e.target.value)}
                placeholder="เช่น รถออกเวลา 06:00 น. หน้าศาลากลาง แต่งกายเสื้อเหลือง"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-slate-200">URL ภาพแบนเนอร์ (ถ้ามี)</label>
                <input
                  className={inputCls}
                  value={bannerUrl}
                  onChange={(e) => setBannerUrl(e.target.value)}
                  placeholder="https://..."
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-200">หรืออัปโหลดภาพแบนเนอร์ใหม่ (≤ 2 MB)</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setBannerFile(e.target.files?.[0] ?? null)}
                  className="block w-full text-xs text-slate-300 file:mr-2 file:rounded file:border-0 file:bg-white/15 file:px-2.5 file:py-1.5 file:text-xs file:text-white"
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-slate-200">ลิงก์กลุ่ม LINE / LINE OA</label>
                <input
                  className={inputCls}
                  value={contactLineUrl}
                  onChange={(e) => setContactLineUrl(e.target.value)}
                  placeholder="https://line.me/..."
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-200">เบอร์โทรผู้ประสานงาน</label>
                <input
                  className={inputCls}
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="08x-xxx-xxxx"
                />
              </div>
            </div>

   {/* สวิตช์เปิด-ปิดประเด็นสำรวจแบบยืดหยุ่น */}
            <div className="space-y-3 border-t border-white/15 pt-4 text-xs text-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-white">เลือกหัวข้อที่ต้องการสำรวจ</h3>
                <span className="text-[11px] text-cyan-200">
                  สมาชิกจะเห็นปุ่ม “เข้าร่วมงาน” / “ไม่เข้าร่วมงาน” เป็นค่าหลักเสมอ
                </span>
              </div>

              {/* หัวข้อหลักที่เปิดใช้งานเสมอ */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-emerald-400/70 bg-emerald-950 px-3.5 py-2.5 text-sm text-white">
                <label className="flex items-center gap-2.5 font-semibold text-white">
                  <input
                    type="checkbox"
                    checked
                    readOnly
                    disabled
                    aria-label="การเข้าร่วมกิจกรรม (เปิดใช้งานเสมอ)"
                    className="h-4 w-4 shrink-0 cursor-not-allowed accent-emerald-400"
                  />
                  <span>การเข้าร่วมกิจกรรม: เข้าร่วมงาน / ไม่เข้าร่วมงาน</span>
                </label>
                <span className="rounded-full border border-emerald-300/60 bg-[#0a1128] px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200">
                  หัวข้อหลัก (เปิดเสมอ)
                </span>
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                <label
                  className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-sm font-medium transition ${
                    allowCompanions
                      ? 'border-[#98FB98]/70 bg-[#0a1128] text-white'
                      : 'border-white/20 bg-[#0a1128]/60 text-slate-100 hover:border-white/40'
                  }`}
                >
                  <input
                    type="checkbox"
                    className="h-4 w-4 shrink-0 accent-[#98FB98]"
                    checked={allowCompanions}
                    onChange={(e) => setAllowCompanions(e.target.checked)}
                  />
                  <span>อนุญาตเพิ่มผู้ติดตาม (คู่สมรส/ครอบครัว)</span>
                </label>

                <label
                  className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-sm font-medium transition ${
                    collectFee
                      ? 'border-[#98FB98]/70 bg-[#0a1128] text-white'
                      : 'border-white/20 bg-[#0a1128]/60 text-slate-100 hover:border-white/40'
                  }`}
                >
                  <input
                    type="checkbox"
                    className="h-4 w-4 shrink-0 accent-[#98FB98]"
                    checked={collectFee}
                    onChange={(e) => setCollectFee(e.target.checked)}
                  />
                  <span>มีการเก็บค่าใช้จ่าย / ลิงก์ไปหน้าโอนเงิน</span>
                </label>

                <label
                  className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-sm font-medium transition ${
                    surveyTravel
                      ? 'border-[#98FB98]/70 bg-[#0a1128] text-white'
                      : 'border-white/20 bg-[#0a1128]/60 text-slate-100 hover:border-white/40'
                  }`}
                >
                  <input
                    type="checkbox"
                    className="h-4 w-4 shrink-0 accent-[#98FB98]"
                    checked={surveyTravel}
                    onChange={(e) => setSurveyTravel(e.target.checked)}
                  />
                  <span>สำรวจวิธีเดินทาง (รถส่วนกลาง/ร่วมรถ/รถตนเอง)</span>
                </label>

                <label
                  className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-sm font-medium transition ${
                    surveyHotel
                      ? 'border-[#98FB98]/70 bg-[#0a1128] text-white'
                      : 'border-white/20 bg-[#0a1128]/60 text-slate-100 hover:border-white/40'
                  }`}
                >
                  <input
                    type="checkbox"
                    className="h-4 w-4 shrink-0 accent-[#98FB98]"
                    checked={surveyHotel}
                    onChange={(e) => setSurveyHotel(e.target.checked)}
                  />
                  <span>สำรวจที่พักโรงแรม / จับคู่ห้องพัก</span>
                </label>

                <label
                  className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-sm font-medium transition ${
                    surveyShirt
                      ? 'border-[#98FB98]/70 bg-[#0a1128] text-white'
                      : 'border-white/20 bg-[#0a1128]/60 text-slate-100 hover:border-white/40'
                  }`}
                >
                  <input
                    type="checkbox"
                    className="h-4 w-4 shrink-0 accent-[#98FB98]"
                    checked={surveyShirt}
                    onChange={(e) => setSurveyShirt(e.target.checked)}
                  />
                  <span>สำรวจขนาดเสื้อ</span>
                </label>

                <label
                  className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-sm font-medium transition ${
                    allowUndecided
                      ? 'border-[#98FB98]/70 bg-[#0a1128] text-white'
                      : 'border-white/20 bg-[#0a1128]/60 text-slate-100 hover:border-white/40'
                  }`}
                >
                  <input
                    type="checkbox"
                    className="h-4 w-4 shrink-0 accent-[#98FB98]"
                    checked={allowUndecided}
                    onChange={(e) => setAllowUndecided(e.target.checked)}
                  />
                  <span>เพิ่มตัวเลือกที่ 3: “ยังไม่แน่ใจ” (ถ้าไม่ติ๊กจะเหลือ เข้าร่วม / ไม่เข้าร่วม)</span>
                </label>
              </div>

              {allowCompanions && (() => {
                const safeMaxCompanions = Math.min(
                  10,
                  Math.max(0, Math.trunc(Number(maxCompanions) || 0))
                );
                return (
                  <div className="space-y-2 pt-1">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-200">
                          จำนวนผู้ติดตามสูงสุด (คน)
                        </label>
                        <select
                          className={`${inputCls} [color-scheme:dark]`}
                          value={safeMaxCompanions}
                          onChange={(e) => setMaxCompanions(Number(e.target.value))}
                        >
                          {Array.from({ length: 11 }, (_, i) => i).map((n) => (
                            <option
                              key={n}
                              value={n}
                              style={{ backgroundColor: '#0a1128', color: '#ffffff' }}
                            >
                              {n === 0 ? '0 คน (งดผู้ติดตาม)' : `${n} คน`}
                            </option>
                          ))}
                        </select>
                      </div>

                      {collectFee && safeMaxCompanions > 0 && (
                        <div>
                          <label className="mb-1 block text-xs font-medium text-slate-200">
                            ค่าใช้จ่ายต่อผู้ติดตาม (บาท, 0 = เท่าสมาชิก)
                          </label>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            placeholder="0"
                            className={inputCls}
                            value={Number.isFinite(companionFee) ? companionFee : 0}
                            onChange={(e) => {
                              const raw = e.target.value;
                              if (raw === '') {
                                setCompanionFee(0);
                                return;
                              }
                              const num = Number(raw);
                              if (Number.isFinite(num) && num >= 0) {
                                setCompanionFee(num);
                              }
                            }}
                          />
                        </div>
                      )}
                    </div>

                    {safeMaxCompanions === 0 && (
                      <p className="rounded-lg border border-amber-400/50 bg-amber-950/80 px-3 py-1.5 text-[11px] text-amber-100">
                        เลือก 0 คน = งดผู้ติดตาม เมื่อบันทึกแล้วระบบจะปิดการเพิ่มผู้ติดตามในหน้าแบบสำรวจสมาชิกให้อัตโนมัติ
                      </p>
                    )}
                  </div>
                );
              })()}

              {surveyTravel && (
                <div className="pt-1">
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <label className="text-xs font-medium text-slate-200">
                      จุดขึ้นรถส่วนกลาง (บรรทัดละ 1 จุด, เว้นว่างได้)
                    </label>
                    <span className="text-[11px] text-cyan-200">
                      {
                        pickupText
                          .split('\n')
                          .map((s) => s.trim())
                          .filter(Boolean).length
                      }{' '}
                      จุด
                    </span>
                  </div>
                  <textarea
                    rows={3}
                    className="w-full rounded-lg border border-white/20 bg-[#0a1128] px-3 py-2 text-sm leading-relaxed text-white placeholder:text-slate-400 focus:border-[#98FB98] focus:outline-none"
                    value={pickupText}
                    onChange={(e) => setPickupText(e.target.value)}
                    placeholder={'จุดที่ 1 หน้าศาลากลาง\nจุดที่ 2 ปั๊ม ปตท. ...'}
                  />
                </div>
              )}

              {surveyShirt && (
                <div className="space-y-2 pt-1">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-200">
                      ขนาดเสื้อที่เปิดให้เลือก (คั่นด้วยเครื่องหมายจุลภาค ,)
                    </label>
                    <input
                      className={inputCls}
                      value={shirtSizesText}
                      onChange={(e) => setShirtSizesText(e.target.value)}
                      placeholder="S, M, L, XL, 2XL, 3XL, 4XL, 5XL"
                    />
                  </div>
                  {(() => {
                    const parsedSizes = shirtSizesText
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean);
                    if (parsedSizes.length === 0) {
                      return (
                        <p className="text-[11px] text-amber-200">
                          หากเว้นว่าง ระบบจะใช้ค่าเริ่มต้น S, M, L, XL, 2XL, 3XL, 4XL, 5XL
                        </p>
                      );
                    }
                    return (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] text-slate-200">ตัวอย่างปุ่มไซส์:</span>
                        {parsedSizes.map((sz, idx) => (
                          <span
                            key={`${sz}-${idx}`}
                            className="rounded-md border border-white/25 bg-[#0a1128] px-2 py-0.5 font-mono text-[11px] text-cyan-100"
                          >
                            {sz}
                          </span>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          </div>

          {/* ฝั่งขวา: PIN 4 หลัก + สถานะการเปิดรับ */}
          <div className="space-y-4 rounded-2xl border border-white/15 bg-[#002B49] p-5 lg:col-span-5">
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-white">
              <KeyRound className="h-4 w-4 text-[#fcd34d]" /> การเข้าถึง & รหัส PIN 4 หลัก
            </h2>

            <div>
              <label className="mb-1 block text-xs text-slate-200">รูปแบบการเข้าถึง</label>
              <select
                className={inputCls}
                value={accessMode}
                onChange={(e) => setAccessMode(e.target.value as InitialSurveyState['accessMode'])}
              >
                <option value="PIN_OR_EMAIL">ใช้ PIN 4 หลัก หรือ Email (แนะนำ)</option>
                <option value="PIN_ONLY">ใช้ PIN 4 หลักเท่านั้น</option>
                <option value="EMAIL_ONLY">ใช้เฉพาะ Email สมาชิก</option>
              </select>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={pinEnabled}
                onChange={(e) => setPinEnabled(e.target.checked)}
              />
              เปิดใช้งานรหัส PIN 4 หลัก
            </label>

            <div>
              <label className="mb-1 block text-xs text-slate-200">
                {initial.hasPin ? 'เปลี่ยนรหัส PIN ใหม่ (เว้นว่างเพื่อใช้รหัสเดิม)' : 'กำหนดรหัส PIN 4 หลัก *'}
              </label>
              <input
                inputMode="numeric"
                maxLength={4}
                className={`${inputCls} font-mono text-center text-lg tracking-[0.4em]`}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder={initial.hasPin ? '••••' : 'เช่น 1234'}
              />
              {initial.hasPin && (
                <p className="mt-1 text-[11px] text-emerald-200">ระบบตั้งรหัส PIN ไว้แล้ว (เก็บแบบ Hash)</p>
              )}
            </div>

            <div className="space-y-2 border-t border-white/15 pt-3 text-xs text-slate-200">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={isOpen} onChange={(e) => setIsOpen(e.target.checked)} />
                เปิดรับคำตอบแบบสำรวจ
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={allowSelfEdit}
                  onChange={(e) => setAllowSelfEdit(e.target.checked)}
                />
                อนุญาตให้สมาชิกกลับมาแก้ไขคำตอบเองได้
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={showPublicSummary}
                  onChange={(e) => setShowPublicSummary(e.target.checked)}
                />
                แสดงปุ่ม Popup สรุปยอดผู้เข้าร่วมให้สมาชิกดู
              </label>
              <div>
                <label className="mb-1 mt-2 block text-slate-300">วันปิดรับคำตอบ (ค.ศ. YYYY-MM-DD, เว้นว่างได้)</label>
                <input
                  type="date"
                  className={inputCls}
                  value={deadlineDate}
                  onChange={(e) => setDeadlineDate(e.target.value)}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isPending}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#facc15] text-sm font-bold text-[#0a1128] disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {isPending ? 'กำลังบันทึก...' : 'บันทึกการตั้งค่าแบบสำรวจ'}
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-3 rounded-2xl border border-white/15 bg-[#002B49] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-white">
              รายการผู้ตอบและข้อความสอบถามส่วนตัว ({responses.length} ราย)
            </h2>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={responses.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/60 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-100 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" /> ส่งออก Excel (.xlsx)
            </button>
          </div>

          <div className="space-y-2.5">
            {responses.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-300">ยังไม่มีสมาชิกตอบแบบสำรวจ</p>
            ) : (
              responses.map((r) => (
                <div key={r.id} className="rounded-xl border border-white/15 bg-[#0a1128]/70 p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="mr-1.5 font-mono text-cyan-300">
                        {r.member_no ? `[${r.member_no}]` : ''}
                      </span>
                      <span className="font-bold text-white">{r.member_name}</span>
                      {r.companions.length > 0 && (
                        <span className="ml-2 text-emerald-200">
                          (+ ผู้ติดตาม {r.companions.length} คน)
                        </span>
                      )}
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${r.attendance_status === 'ATTENDING'
                          ? 'bg-emerald-500/20 text-emerald-200'
                          : 'bg-slate-500/30 text-slate-200'
                        }`}
                    >
                      {r.attendance_status === 'ATTENDING'
                        ? 'เข้าร่วม'
                        : r.attendance_status === 'NOT_ATTENDING'
                          ? 'ไม่เข้าร่วม'
                          : 'ยังไม่แน่ใจ'}
                    </span>
                  </div>
                  {r.member_note && (
                    <p className="mt-1 text-slate-300">หมายเหตุ: {r.member_note}</p>
                  )}

                  {r.messages.length > 0 && (
                    <div className="mt-2 space-y-1.5 border-t border-white/10 pt-2">
                      {r.messages.map((msg) => (
                        <div
                          key={msg.id}
                          className={`rounded px-2.5 py-1.5 ${msg.sender_role === 'ADMIN'
                              ? 'bg-amber-500/20 text-amber-100'
                              : 'bg-cyan-500/15 text-cyan-50'
                            }`}
                        >
                          <strong>{msg.sender_role === 'ADMIN' ? 'แอดมิน: ' : 'สมาชิก: '}</strong>
                          {msg.message_text}
                        </div>
                      ))}
                      <div className="flex gap-2 pt-1">
                        <input
                          className={`${inputCls} h-9 text-xs`}
                          placeholder="พิมพ์คำตอบถึงสมาชิกท่านนี้..."
                          value={replyDrafts[r.id] ?? ''}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({ ...prev, [r.id]: e.target.value }))
                          }
                        />
                        <button
                          type="button"
                          disabled={isPending || !(replyDrafts[r.id] ?? '').trim()}
                          onClick={() =>
                            startTransition(async () => {
                              const text = (replyDrafts[r.id] ?? '').trim();
                              const res = await replySurveyMessageAction(slug, eventId, r.id, text);
                              if (!res.ok) setToast({ ok: false, text: res.error ?? 'ส่งข้อความไม่สำเร็จ' });
                              else setReplyDrafts((prev) => ({ ...prev, [r.id]: '' }));
                            })
                          }
                          className="shrink-0 rounded-lg bg-[#facc15] px-3 text-xs font-bold text-[#0a1128] disabled:opacity-50"
                        >
                          ตอบกลับ
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      <SurveySummaryPopup
        open={summaryOpen}
        onClose={() => setSummaryOpen(false)}
        title={eventTitle}
        summary={summary}
        responses={responses}
        printHref={printHref}
      />

      <NiiVaaWatermarkFooter />
    </div>
  );
}