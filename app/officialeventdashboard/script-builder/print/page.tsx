'use client';

import React, { useState, useEffect, useMemo, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { createClient } from '@/utils/supabase/client';
import RouteGuard from '@/components/RouteGuard';
import {
  ArrowLeft,
  Printer,
  Loader2,
  SlidersHorizontal,
  RotateCcw,
  FileText,
  ChevronDown,
  ChevronUp,
  Clock,
  User,
  Palette,
  Type,
  AlertCircle,
} from 'lucide-react';

interface AgendaItem {
  id: string;
  event_id?: string;
  sort_order: number;
  title: string;
  start_time: string;
  speaker_role: string;
  main_script: string;
  sub_script?: string;
  details?: string;
}

interface EventSummary {
  id: string;
  title?: string;
  brand_name?: string;
  location_hotel?: string;
  location_province?: string;
  event_date?: string;
  category?: string;
  meta_data?: {
    deceased_name?: string;
    merit_venue_name?: string;
    [key: string]: any;
  } | null;
}

interface ScriptPrintSettings {
  titleFontSize: number;
  mainFontSize: number;
  subFontSize: number;
  lineHeight: number;
  pageMarginMm: number;
  blockGapPx: number;
  accentColor: string;
  titleColor: string;
  mainColor: string;
  subColor: string;
  parenColor: string;
  italicParentheses: boolean;
  zeroPadSequence: boolean;
  showTime: boolean;
  showSpeaker: boolean;
  showDetails: boolean;
  showSubScript: boolean;
  showSubLabel: boolean;
  avoidPageSplit: boolean;
  replaceDeceasedVar: boolean;
}

const STORAGE_KEY = 'niivaa_script_a4_settings_v1';

const COLOR_PRESETS: Array<{
  id: string;
  name: string;
  accentColor: string;
  titleColor: string;
  mainColor: string;
  subColor: string;
  parenColor: string;
}> = [
  {
    id: 'navy-teal',
    name: 'กรมท่า-เขียวอมฟ้า',
    accentColor: '#0f294a',
    titleColor: '#0f294a',
    mainColor: '#1e293b',
    subColor: '#475569',
    parenColor: '#0f766e',
  },
  {
    id: 'teal-modern',
    name: 'เขียวมรกต-ทันสมัย',
    accentColor: '#0f766e',
    titleColor: '#115e59',
    mainColor: '#0f172a',
    subColor: '#475569',
    parenColor: '#0369a1',
  },
  {
    id: 'amber-formal',
    name: 'อำพัน-สุภาพ (งานพิธี)',
    accentColor: '#92400e',
    titleColor: '#451a03',
    mainColor: '#1c1917',
    subColor: '#57534e',
    parenColor: '#78716c',
  },
  {
    id: 'ink-saver',
    name: 'ดำ-เทา (ประหยัดหมึก)',
    accentColor: '#111827',
    titleColor: '#111827',
    mainColor: '#111827',
    subColor: '#4b5563',
    parenColor: '#374151',
  },
];

const DEFAULT_SETTINGS: ScriptPrintSettings = {
  titleFontSize: 17,
  mainFontSize: 15,
  subFontSize: 12,
  lineHeight: 1.75,
  pageMarginMm: 12,
  blockGapPx: 14,
  accentColor: COLOR_PRESETS[0].accentColor,
  titleColor: COLOR_PRESETS[0].titleColor,
  mainColor: COLOR_PRESETS[0].mainColor,
  subColor: COLOR_PRESETS[0].subColor,
  parenColor: COLOR_PRESETS[0].parenColor,
  italicParentheses: true,
  zeroPadSequence: true,
  showTime: true,
  showSpeaker: true,
  showDetails: true,
  showSubScript: true,
  showSubLabel: true,
  avoidPageSplit: true,
  replaceDeceasedVar: true,
};

interface TextSegment {
  text: string;
  isParen: boolean;
}

// แยกข้อความในวงเล็บ (...) หรือ （...） รองรับวงเล็บซ้อน และไม่ให้วงเล็บที่ลืมปิดทำให้ทั้งหน้าเอียง
function splitParenthesesSegments(input: string): TextSegment[] {
  const segments: TextSegment[] = [];
  let buffer = '';
  let depth = 0;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === '(' || ch === '（') {
      if (depth === 0 && buffer) {
        segments.push({ text: buffer, isParen: false });
        buffer = '';
      }
      depth += 1;
      buffer += ch;
    } else if ((ch === ')' || ch === '）') && depth > 0) {
      buffer += ch;
      depth -= 1;
      if (depth === 0) {
        segments.push({ text: buffer, isParen: true });
        buffer = '';
      }
    } else {
      buffer += ch;
    }
  }

  if (buffer) {
    segments.push({ text: buffer, isParen: false });
  }

  return segments;
}

function renderFormattedText(
  rawText: string,
  options: {
    parenColor: string;
    italicParentheses: boolean;
    accentColor: string;
    deceasedName?: string;
    replaceDeceasedVar: boolean;
  }
): React.ReactNode {
  if (!rawText) return null;

  const processed =
    options.replaceDeceasedVar && options.deceasedName
      ? rawText.replaceAll('{{DECEASED_NAME}}', options.deceasedName)
      : rawText;

  const segments = splitParenthesesSegments(processed);

  return segments.map((seg, idx) => {
    if (seg.isParen) {
      return (
        <span
          key={`p-${idx}`}
          style={{
            fontStyle: options.italicParentheses ? 'italic' : 'normal',
            color: options.parenColor,
          }}
        >
          {seg.text}
        </span>
      );
    }

    // เน้นตัวแปร {{...}} ที่ยังไม่ได้ถูกแทนที่ให้มองเห็นชัดก่อนขึ้นเวที
    const parts = seg.text.split(/(\{\{[A-Z0-9_]+\}\})/g);
    return (
      <React.Fragment key={`t-${idx}`}>
        {parts.map((part, pIdx) => {
          if (/^\{\{[A-Z0-9_]+\}\}$/.test(part)) {
            return (
              <span
                key={`v-${pIdx}`}
                className="inline-block px-1.5 py-0.5 mx-0.5 rounded text-[0.86em] font-bold border border-dashed align-baseline"
                style={{
                  color: options.accentColor,
                  borderColor: `${options.accentColor}66`,
                  backgroundColor: `${options.accentColor}0d`,
                }}
              >
                {part}
              </span>
            );
          }
          return <React.Fragment key={`s-${pIdx}`}>{part}</React.Fragment>;
        })}
      </React.Fragment>
    );
  });
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(15, 41, 74, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some((v) => Number.isNaN(v))) return `rgba(15, 41, 74, ${alpha})`;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function ScriptA4PrintContent() {
  const supabase = useMemo(() => createClient(), []);
  const searchParams = useSearchParams();
  const eventId = searchParams.get('event_id') || '';

  const [eventData, setEventData] = useState<EventSummary | null>(null);
  const [cues, setCues] = useState<AgendaItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [settings, setSettings] = useState<ScriptPrintSettings>(DEFAULT_SETTINGS);
  const [settingsHydrated, setSettingsHydrated] = useState(false);
  const [isControlsOpen, setIsControlsOpen] = useState(true);
  const [docHeading, setDocHeading] = useState('');

  // โหลดค่าที่เคยปรับแต่งไว้ในเบราว์เซอร์
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          setSettings((prev) => ({ ...prev, ...parsed }));
        }
      }
    } catch {
      // ข้ามกรณี localStorage ใช้งานไม่ได้
    } finally {
      setSettingsHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!settingsHydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ข้ามกรณี localStorage เต็มหรือถูกปิด
    }
  }, [settings, settingsHydrated]);

  useEffect(() => {
    if (!eventId) {
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    const loadData = async () => {
      setIsLoading(true);
      setErrorMsg(null);
      try {
        const [evtRes, cueRes] = await Promise.all([
          supabase
            .from('events')
            .select('id, title, brand_name, location_hotel, location_province, event_date, category, meta_data')
            .eq('id', eventId)
            .maybeSingle(),
          supabase
            .from('event_agenda_items')
            .select('id, event_id, sort_order, title, start_time, speaker_role, main_script, sub_script, details')
            .eq('event_id', eventId)
            .order('sort_order', { ascending: true }),
        ]);

        if (cancelled) return;
        if (evtRes.error) throw evtRes.error;
        if (cueRes.error) throw cueRes.error;

        setEventData(evtRes.data as EventSummary | null);
        setCues((cueRes.data as AgendaItem[]) || []);
      } catch (err: any) {
        if (!cancelled) {
          setErrorMsg(err?.message || 'ไม่สามารถโหลดข้อมูลสคริปต์ได้');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    loadData();
    return () => {
      cancelled = true;
    };
  }, [eventId, supabase]);

  // รับประกันให้ขนาดฟอนต์ของ sub_script เล็กกว่าสคริปต์หลักเสมอ
  const maxSubFontSize = Math.max(9, settings.mainFontSize - 1);
  const effectiveSubFontSize = Math.min(settings.subFontSize, maxSubFontSize);
  const effectiveDetailFontSize = Math.max(9, effectiveSubFontSize - 0.5);

  const updateSetting = <K extends keyof ScriptPrintSettings>(
    key: K,
    value: ScriptPrintSettings[K]
  ) => {
    setSettings((prev) => {
      const next = { ...prev, [key]: value };
      if (key === 'mainFontSize') {
        const cap = Math.max(9, Number(value) - 1);
        if (next.subFontSize > cap) next.subFontSize = cap;
      }
      return next;
    });
  };

  const applyPreset = (preset: (typeof COLOR_PRESETS)[number]) => {
    setSettings((prev) => ({
      ...prev,
      accentColor: preset.accentColor,
      titleColor: preset.titleColor,
      mainColor: preset.mainColor,
      subColor: preset.subColor,
      parenColor: preset.parenColor,
    }));
  };

  const isFuneral = String(eventData?.category || '').trim().toLowerCase() === 'funeral';
  const deceasedName = eventData?.meta_data?.deceased_name?.trim() || '';
  const venueText = [
    eventData?.location_hotel || eventData?.meta_data?.merit_venue_name || '',
    eventData?.location_province ? `จ.${eventData.location_province}` : '',
  ]
    .filter(Boolean)
    .join(' ');
  const dateText = eventData?.event_date
    ? new Date(eventData.event_date).toLocaleDateString('th-TH', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : '';
  const printedDateText = new Date().toLocaleDateString('th-TH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  if (!eventId) {
    return (
      <div className="min-h-screen bg-[#020617] text-slate-200 flex flex-col items-center justify-center p-6 text-center gap-3">
        <AlertCircle size={36} className="text-amber-400" />
        <h1 className="text-base font-bold text-white">ไม่พบรหัสงาน (event_id)</h1>
        <Link
          href="/eventhub"
          className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold"
        >
          กลับหน้า EventHub
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#020617] text-slate-100 print:bg-white print:text-slate-900 font-sans pb-16 print:pb-0">
      <style
        dangerouslySetInnerHTML={{
          __html: `
            @page {
              size: A4 portrait;
              margin: ${settings.pageMarginMm}mm;
              @bottom-right {
                content: "หน้า " counter(page) " / " counter(pages);
                font-size: 9pt;
                color: #64748b;
              }
            }
            @media print {
              html, body {
                background: #ffffff !important;
                color: #0f172a !important;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
              }
              .a4-sheet {
                box-shadow: none !important;
                border: none !important;
                border-radius: 0 !important;
                margin: 0 !important;
                padding: 0 !important;
                max-width: none !important;
                width: 100% !important;
              }
            }
          `,
        }}
      />

      {/* ================= แถบเครื่องมือปรับแต่ง (ซ่อนอัตโนมัติตอนพิมพ์) ================= */}
      <div className="print:hidden sticky top-0 z-40 bg-[#0b1430]/95 backdrop-blur-xl border-b border-white/10 shadow-2xl">
        <div className="max-w-[220mm] mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              href={`/officialeventdashboard/script-builder?event_id=${encodeURIComponent(eventId)}`}
              className="p-2 bg-white/5 hover:bg-white/10 rounded-xl border border-white/10 text-slate-200 transition-colors shrink-0"
              title="กลับไปหน้าแก้ไขสคริปต์"
            >
              <ArrowLeft size={16} />
            </Link>
            <div className="min-w-0">
              <h1 className="text-sm font-black text-cyan-300 flex items-center gap-1.5 truncate">
                <FileText size={16} className="shrink-0" />
                <span>เตรียมสคริปต์พิธีกรขนาด A4</span>
              </h1>
              <p className="text-[11px] text-slate-400 truncate">
                ปรับขนาดฟอนต์ สี และตัวเลือกแสดงผลก่อนพิมพ์ ({cues.length} บล็อก)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsControlsOpen((v) => !v)}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/15 text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              <SlidersHorizontal size={14} className="text-cyan-400" />
              <span>ปรับรูปแบบ</span>
              {isControlsOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              disabled={isLoading || cues.length === 0}
              className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 disabled:opacity-40 text-white text-xs font-black flex items-center gap-1.5 border border-cyan-400/40 shadow-lg transition-colors"
            >
              <Printer size={15} /> พิมพ์ / บันทึก PDF (A4)
            </button>
          </div>
        </div>

        {/* แผงปรับขนาดและสี */}
        {isControlsOpen && (
          <div className="border-t border-white/10 bg-[#060d20]/95">
            <div className="max-w-[220mm] mx-auto px-4 py-3.5 space-y-3.5 text-xs">
              {/* แถว 1: ธีมสีสำเร็จรูป + หัวเอกสาร */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold text-slate-400 flex items-center gap-1 mr-1">
                    <Palette size={13} className="text-amber-400" /> ธีมสีด่วน:
                  </span>
                  {COLOR_PRESETS.map((preset) => {
                    const isSelected =
                      settings.accentColor.toLowerCase() === preset.accentColor.toLowerCase() &&
                      settings.mainColor.toLowerCase() === preset.mainColor.toLowerCase();
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => applyPreset(preset)}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 transition-all ${
                          isSelected
                            ? 'bg-white/15 border-cyan-400 text-white'
                            : 'bg-black/40 border-white/10 text-slate-300 hover:border-white/30'
                        }`}
                      >
                        <span
                          className="w-3 h-3 rounded-full border border-white/30 shrink-0"
                          style={{ backgroundColor: preset.accentColor }}
                        />
                        {preset.name}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setSettings(DEFAULT_SETTINGS)}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-white/10 text-[11px] font-bold flex items-center gap-1"
                >
                  <RotateCcw size={12} /> รีเซ็ตค่าเริ่มต้น
                </button>
              </div>

              {/* แถว 2: ปรับขนาดฟอนต์และระยะห่าง */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 bg-black/35 p-3 rounded-xl border border-white/10">
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-300 font-bold flex items-center gap-1">
                      <Type size={12} className="text-cyan-400" /> หัวข้อบล็อก
                    </span>
                    <span className="font-mono text-cyan-300 font-bold">{settings.titleFontSize}px</span>
                  </div>
                  <input
                    type="range"
                    min={13}
                    max={28}
                    step={1}
                    value={settings.titleFontSize}
                    onChange={(e) => updateSetting('titleFontSize', Number(e.target.value))}
                    className="w-full accent-cyan-400 cursor-pointer"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-300 font-bold">สคริปต์หลัก</span>
                    <span className="font-mono text-amber-300 font-bold">{settings.mainFontSize}px</span>
                  </div>
                  <input
                    type="range"
                    min={11}
                    max={28}
                    step={0.5}
                    value={settings.mainFontSize}
                    onChange={(e) => updateSetting('mainFontSize', Number(e.target.value))}
                    className="w-full accent-amber-400 cursor-pointer"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-300 font-bold">Sub script (รอง)</span>
                    <span className="font-mono text-emerald-300 font-bold">{effectiveSubFontSize}px</span>
                  </div>
                  <input
                    type="range"
                    min={9}
                    max={maxSubFontSize}
                    step={0.5}
                    value={effectiveSubFontSize}
                    onChange={(e) => updateSetting('subFontSize', Number(e.target.value))}
                    className="w-full accent-emerald-400 cursor-pointer"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-300 font-bold">ระยะบรรทัด</span>
                    <span className="font-mono text-slate-200 font-bold">{settings.lineHeight.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={1.4}
                    max={2.2}
                    step={0.05}
                    value={settings.lineHeight}
                    onChange={(e) => updateSetting('lineHeight', Number(e.target.value))}
                    className="w-full accent-teal-400 cursor-pointer"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-300 font-bold">ขอบกระดาษ A4</span>
                    <span className="font-mono text-slate-200 font-bold">{settings.pageMarginMm}mm</span>
                  </div>
                  <select
                    value={settings.pageMarginMm}
                    onChange={(e) => updateSetting('pageMarginMm', Number(e.target.value))}
                    className="w-full bg-slate-900 border border-white/15 rounded-lg px-2 py-1 text-[11px] text-white outline-none focus:border-cyan-400"
                  >
                    <option value={8}>แคบ (8 mm)</option>
                    <option value={12}>มาตรฐาน (12 mm)</option>
                    <option value={16}>กว้าง (16 mm)</option>
                  </select>
                </div>
              </div>

              {/* แถว 3: เลือกสีแต่ละส่วน */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {[
                  { key: 'accentColor' as const, label: 'แถบเน้น / เลขลำดับ' },
                  { key: 'titleColor' as const, label: 'หัวข้อบล็อก' },
                  { key: 'mainColor' as const, label: 'สคริปต์หลัก' },
                  { key: 'subColor' as const, label: 'Sub script' },
                  { key: 'parenColor' as const, label: 'ข้อความในวงเล็บ' },
                ].map((c) => (
                  <label
                    key={c.key}
                    className="flex items-center gap-2 bg-black/35 border border-white/10 rounded-xl px-2.5 py-1.5 cursor-pointer hover:border-white/25"
                  >
                    <input
                      type="color"
                      value={settings[c.key]}
                      onChange={(e) => updateSetting(c.key, e.target.value)}
                      className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer shrink-0 p-0"
                    />
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold text-slate-200 truncate">{c.label}</div>
                      <div className="text-[9px] font-mono text-slate-400 uppercase">{settings[c.key]}</div>
                    </div>
                  </label>
                ))}
              </div>

              {/* แถว 4: ตัวเลือกแสดงผล + หัวเอกสารกำหนดเอง */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-0.5 text-[11px] text-slate-200">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.italicParentheses}
                    onChange={(e) => updateSetting('italicParentheses', e.target.checked)}
                    className="accent-teal-400"
                  />
                  <span>ข้อความใน (...) เป็นตัวเอียง</span>
                </label>

                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.showSubScript}
                    onChange={(e) => updateSetting('showSubScript', e.target.checked)}
                    className="accent-teal-400"
                  />
                  <span>แสดง Sub script</span>
                </label>

                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.showDetails}
                    onChange={(e) => updateSetting('showDetails', e.target.checked)}
                    className="accent-teal-400"
                  />
                  <span>แสดงคิวเวที (details)</span>
                </label>

                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.showTime}
                    onChange={(e) => updateSetting('showTime', e.target.checked)}
                    className="accent-teal-400"
                  />
                  <span>เวลา</span>
                </label>

                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.showSpeaker}
                    onChange={(e) => updateSetting('showSpeaker', e.target.checked)}
                    className="accent-teal-400"
                  />
                  <span>ผู้พูด</span>
                </label>

                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.zeroPadSequence}
                    onChange={(e) => updateSetting('zeroPadSequence', e.target.checked)}
                    className="accent-teal-400"
                  />
                  <span>เลข 01, 02</span>
                </label>

                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.avoidPageSplit}
                    onChange={(e) => updateSetting('avoidPageSplit', e.target.checked)}
                    className="accent-teal-400"
                  />
                  <span>กันบล็อกขาดข้ามหน้า</span>
                </label>

                {deceasedName && (
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.replaceDeceasedVar}
                      onChange={(e) => updateSetting('replaceDeceasedVar', e.target.checked)}
                      className="accent-amber-400"
                    />
                    <span>แทนที่ชื่อผู้วายชนม์</span>
                  </label>
                )}

                <input
                  type="text"
                  value={docHeading}
                  onChange={(e) => setDocHeading(e.target.value)}
                  placeholder="หัวเอกสารกำหนดเอง (เว้นว่างใช้ชื่องาน)"
                  className="ml-auto w-full sm:w-60 bg-black/50 border border-white/15 rounded-lg px-2.5 py-1 text-[11px] text-white outline-none focus:border-cyan-400"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ================= แผ่นพรีวิวกระดาษ A4 แนวตั้ง ================= */}
      <div className="px-3 sm:px-6 pt-6 print:p-0">
        {isLoading ? (
          <div className="py-24 flex flex-col items-center justify-center gap-3 text-cyan-400">
            <Loader2 size={28} className="animate-spin" />
            <span className="text-sm font-bold">กำลังจัดเตรียมหน้าสคริปต์ A4...</span>
          </div>
        ) : errorMsg ? (
          <div className="max-w-lg mx-auto py-16 text-center bg-slate-900/70 border border-red-500/30 rounded-2xl p-6 space-y-2">
            <AlertCircle size={32} className="mx-auto text-red-400" />
            <p className="text-sm font-bold text-red-300">เกิดข้อผิดพลาดในการโหลดข้อมูล</p>
            <p className="text-xs text-slate-400">{errorMsg}</p>
          </div>
        ) : cues.length === 0 ? (
          <div className="max-w-lg mx-auto py-20 text-center bg-slate-900/60 border border-dashed border-white/15 rounded-2xl p-6 space-y-3">
            <FileText size={36} className="mx-auto text-slate-500" />
            <p className="text-sm font-bold text-white">ยังไม่มีบล็อกสคริปต์ในงานนี้</p>
            <p className="text-xs text-slate-400">กรุณาเพิ่มบล็อกสคริปต์และกดบันทึกในหน้าแก้ไขสคริปต์ก่อนครับ</p>
            <Link
              href={`/officialeventdashboard/script-builder?event_id=${encodeURIComponent(eventId)}`}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold"
            >
              <ArrowLeft size={14} /> กลับหน้าแก้ไขสคริปต์
            </Link>
          </div>
        ) : (
          <article className="a4-sheet max-w-[210mm] mx-auto bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-200 p-6 sm:p-10">
            {/* หัวเอกสารสมัยใหม่ */}
            <header
              className="pb-4 mb-5 relative"
              style={{ borderBottom: `3px solid ${settings.accentColor}` }}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div
                    className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase text-white"
                    style={{ backgroundColor: settings.accentColor }}
                  >
                    {isFuneral ? 'สคริปต์พิธีกรงานบำเพ็ญกุศลและฌาปนกิจ' : 'สคริปต์พิธีกรดำเนินรายการ (MC Script)'}
                  </div>
                  <h2
                    className="text-xl sm:text-2xl font-black leading-snug"
                    style={{ color: settings.titleColor }}
                  >
                    {docHeading.trim() || eventData?.title || 'สคริปต์พิธีการ'}
                  </h2>
                  {deceasedName && (
                    <p className="text-sm font-bold text-slate-700">
                      อุทิศแด่: {deceasedName}
                    </p>
                  )}
                  {(venueText || dateText) && (
                    <p className="text-xs text-slate-600">
                      {[dateText, venueText].filter(Boolean).join(' • ')}
                    </p>
                  )}
                </div>

                <div className="text-right shrink-0 space-y-0.5">
                  <div
                    className="text-xs font-black px-2.5 py-1 rounded-lg border"
                    style={{
                      color: settings.accentColor,
                      borderColor: hexToRgba(settings.accentColor, 0.3),
                      backgroundColor: hexToRgba(settings.accentColor, 0.06),
                    }}
                  >
                    รวม {cues.length} ช่วง
                  </div>
                  <div className="text-[10px] text-slate-500 pt-0.5">
                    พิมพ์เมื่อ {printedDateText}
                  </div>
                </div>
              </div>
            </header>

            {/* รายการบล็อกสคริปต์ */}
            <div className="flex flex-col" style={{ gap: `${settings.blockGapPx}px` }}>
              {cues.map((cue, idx) => {
                const rawSeq = Number.isFinite(Number(cue.sort_order)) && Number(cue.sort_order) > 0
                  ? Number(cue.sort_order)
                  : idx + 1;
                const seqLabel = settings.zeroPadSequence ? String(rawSeq).padStart(2, '0') : String(rawSeq);

                return (
                  <section
                    key={cue.id}
                    className={`rounded-xl border overflow-hidden ${settings.avoidPageSplit ? 'break-inside-avoid' : ''}`}
                    style={{
                      borderColor: hexToRgba(settings.accentColor, 0.22),
                      borderLeftWidth: '5px',
                      borderLeftColor: settings.accentColor,
                    }}
                  >
                    {/* หัวบล็อก: เลขลำดับ + หัวข้อสคริปต์ + เวลา/ผู้พูด */}
                    <div
                      className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 border-b"
                      style={{
                        backgroundColor: hexToRgba(settings.accentColor, 0.055),
                        borderBottomColor: hexToRgba(settings.accentColor, 0.16),
                      }}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <span
                          className="min-w-[30px] h-[30px] px-1.5 rounded-lg text-white font-mono font-black text-xs flex items-center justify-center shrink-0"
                          style={{ backgroundColor: settings.accentColor }}
                        >
                          {seqLabel}
                        </span>
                        <h3
                          className="font-black leading-snug break-words"
                          style={{
                            color: settings.titleColor,
                            fontSize: `${settings.titleFontSize}px`,
                          }}
                        >
                          {cue.title || `ช่วงที่ ${seqLabel}`}
                        </h3>
                      </div>

                      {(settings.showTime && cue.start_time) || (settings.showSpeaker && cue.speaker_role) ? (
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {settings.showTime && cue.start_time && (
                            <span
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border font-mono font-bold text-[10.5px]"
                              style={{
                                color: settings.accentColor,
                                borderColor: hexToRgba(settings.accentColor, 0.28),
                              }}
                            >
                              <Clock size={10.5} /> {cue.start_time}
                            </span>
                          )}
                          {settings.showSpeaker && cue.speaker_role && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-slate-300 text-slate-700 font-bold text-[10.5px]">
                              <User size={10.5} /> {cue.speaker_role}
                            </span>
                          )}
                        </div>
                      ) : null}
                    </div>

                    {/* เนื้อหาในบล็อก */}
                    <div className="px-4 py-3 space-y-2.5 bg-white">
                      {/* หมายเหตุคิวเวที */}
                      {settings.showDetails && cue.details?.trim() && (
                        <div
                          className="px-3 py-1.5 rounded-r-lg border-l-[3px] text-slate-700 italic leading-relaxed"
                          style={{
                            fontSize: `${effectiveDetailFontSize}px`,
                            borderLeftColor: hexToRgba(settings.accentColor, 0.55),
                            backgroundColor: hexToRgba(settings.accentColor, 0.04),
                          }}
                        >
                          <strong className="not-italic mr-1" style={{ color: settings.accentColor }}>
                            [คิวเวที]
                          </strong>
                          {cue.details}
                        </div>
                      )}

                      {/* สคริปต์หลัก (main_script) */}
                      <div
                        className="whitespace-pre-wrap break-words"
                        style={{
                          fontSize: `${settings.mainFontSize}px`,
                          lineHeight: settings.lineHeight,
                          color: settings.mainColor,
                        }}
                      >
                        {cue.main_script?.trim() ? (
                          renderFormattedText(cue.main_script, {
                            parenColor: settings.parenColor,
                            italicParentheses: settings.italicParentheses,
                            accentColor: settings.accentColor,
                            deceasedName,
                            replaceDeceasedVar: settings.replaceDeceasedVar,
                          })
                        ) : (
                          <span className="italic text-slate-400">（ไม่มีบทพูดหลักในช่วงนี้）</span>
                        )}
                      </div>

                      {/* Lower sub-script (sub_script) ขนาดฟอนต์เล็กกว่าสคริปต์หลักเสมอ */}
                      {settings.showSubScript && cue.sub_script?.trim() && (
                        <div
                          className="pt-2 border-t border-dashed whitespace-pre-wrap break-words"
                          style={{
                            borderTopColor: hexToRgba(settings.accentColor, 0.25),
                            fontSize: `${effectiveSubFontSize}px`,
                            lineHeight: Math.max(1.45, settings.lineHeight - 0.1),
                            color: settings.subColor,
                          }}
                        >
                          {settings.showSubLabel && (
                            <span
                              className="inline-block mr-1.5 px-1.5 py-0.5 rounded text-[0.82em] font-bold align-baseline"
                              style={{
                                backgroundColor: hexToRgba(settings.subColor, 0.12),
                                color: settings.subColor,
                              }}
                            >
                              ข้อมูลเสริม / บทสำรอง
                            </span>
                          )}
                          {renderFormattedText(cue.sub_script, {
                            parenColor: settings.parenColor,
                            italicParentheses: settings.italicParentheses,
                            accentColor: settings.accentColor,
                            deceasedName,
                            replaceDeceasedVar: settings.replaceDeceasedVar,
                          })}
                        </div>
                      )}
                    </div>
                  </section>
                );
              })}
            </div>

            {/* ท้ายกระดาษ */}
            <footer className="mt-6 pt-3 border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-400">
              <span>{eventData?.brand_name || 'NiiVaa SmartEvent'}</span>
              <span>เอกสารสำหรับพิธีกรใช้บนเวที</span>
            </footer>
          </article>
        )}
      </div>
    </div>
  );
}

export default function ScriptA4PrintPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#020617] text-cyan-400 flex items-center justify-center font-bold">
          กำลังโหลดหน้าเตรียมสคริปต์ A4...
        </div>
      }
    >
      <RouteGuard allowedRoles={['admin', 'mc']}>
        <ScriptA4PrintContent />
      </RouteGuard>
    </Suspense>
  );
}