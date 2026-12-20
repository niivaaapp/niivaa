'use client';

import React, { useMemo } from 'react';
import { Clock, User } from 'lucide-react';
import {
  type DonationAssignmentLike,
  parseCashAmount,
  parseDonatedItems,
} from '@/components/DonationSummaryCard';

export interface PrintAgendaItem {
  id: string;
  event_id?: string;
  sort_order: number;
  title: string;
  start_time: string;
  duration_minutes?: number | null;
  speaker_role: string;
  responsible_person?: string | null;
  main_script: string;
  sub_script?: string;
  details?: string;
  media_type?: string | null;
  media_url?: string | null;
  visual_audio_cue?: string | null;
  reference_url?: string | null;
}

export interface PrintEventSummary {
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
    card_front_url?: string;
    card_inside_url?: string;
    documents?: {
      bio?: string;
      royal_grace?: string;
      eulogy?: string;
    };
    short_bio?: string;
    [key: string]: any;
  } | null;
}

// ใช้คีย์เดียวกับ app/officialeventdashboard/script-builder/print/page.tsx
export const SCRIPT_A4_STORAGE_KEY = 'niivaa_script_a4_settings_v1';

export interface ScriptA4Settings {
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
  // ฟิลด์เสริมสำหรับเลือกฟอนต์และรูปแบบต้นฉบับ script-builder
  fontFamily?: string;
  showMediaCue?: boolean;
  classicBoldMain?: boolean;
}

export interface ScriptColorPreset {
  id: string;
  name: string;
  accentColor: string;
  titleColor: string;
  mainColor: string;
  subColor: string;
  parenColor: string;
  extraSettings?: Partial<ScriptA4Settings>;
}

export const SCRIPT_FONT_OPTIONS: Array<{ id: string; label: string; value: string }> = [
  { id: 'system', label: 'ฟอนต์ระบบ (Sans-serif ทันสมัย)', value: '' },
  {
    id: 'sarabun-psk',
    label: 'TH Sarabun PSK (ต้นฉบับ script-builder)',
    value: '"TH Sarabun PSK", "TH Sarabun New", "Sarabun", serif',
  },
  {
    id: 'sarabun-new',
    label: 'TH Sarabun New / Sarabun',
    value: '"TH Sarabun New", "Sarabun", serif',
  },
  {
    id: 'noto-thai',
    label: 'Noto Sans Thai / Prompt',
    value: '"Noto Sans Thai", "Prompt", sans-serif',
  },
];

export const SCRIPT_COLOR_PRESETS: ScriptColorPreset[] = [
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
  {
    id: 'classic-sarabun',
    name: 'ต้นฉบับ Sarabun',
    accentColor: '#2563eb',
    titleColor: '#0f172a',
    mainColor: '#000000',
    subColor: '#4b5563',
    parenColor: '#1f2937',
    extraSettings: {
      fontFamily: '"TH Sarabun PSK", "TH Sarabun New", "Sarabun", serif',
      titleFontSize: 24,
      mainFontSize: 26,
      subFontSize: 21,
      lineHeight: 1.45,
      zeroPadSequence: false,
      classicBoldMain: true,
    },
  },
];

export const DEFAULT_SCRIPT_A4_SETTINGS: ScriptA4Settings = {
  titleFontSize: 17,
  mainFontSize: 15,
  subFontSize: 12,
  lineHeight: 1.75,
  pageMarginMm: 12,
  blockGapPx: 14,
  accentColor: '#0f294a',
  titleColor: '#0f294a',
  mainColor: '#1e293b',
  subColor: '#475569',
  parenColor: '#0f766e',
  italicParentheses: true,
  zeroPadSequence: true,
  showTime: true,
  showSpeaker: true,
  showDetails: true,
  showSubScript: true,
  showSubLabel: true,
  avoidPageSplit: true,
  replaceDeceasedVar: true,
  fontFamily: '',
  showMediaCue: true,
  classicBoldMain: true,
};

function hexToRgba(hex: string, alpha: number): string {
  const clean = (hex || '').replace('#', '');
  if (clean.length !== 6) return `rgba(10, 17, 40, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some((v) => Number.isNaN(v))) return `rgba(10, 17, 40, ${alpha})`;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// รองรับวงเล็บซ้อนและกรณีลืมปิดวงเล็บ ไม่ทำให้ทั้งหน้าเอียง
function splitParenthesesSegments(input: string): { text: string; isParen: boolean }[] {
  const segments: { text: string; isParen: boolean }[] = [];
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
  if (buffer) segments.push({ text: buffer, isParen: false });
  return segments;
}

function renderFormattedScriptText(
  rawText: string,
  opts: {
    parenColor: string;
    italicParentheses: boolean;
    accentColor: string;
    deceasedName?: string;
    replaceDeceasedVar: boolean;
    italicFontSizePx?: number;
  }
) {
  if (!rawText) return null;
  const processed =
    opts.replaceDeceasedVar && opts.deceasedName
      ? rawText.replaceAll('{{DECEASED_NAME}}', opts.deceasedName)
      : rawText;

  return splitParenthesesSegments(processed).map((seg, idx) => {
    if (seg.isParen) {
      return (
        <span
          key={`p-${idx}`}
          style={{
            fontStyle: opts.italicParentheses ? 'italic' : 'normal',
            color: opts.parenColor,
            ...(opts.italicFontSizePx
              ? { fontSize: `${opts.italicFontSizePx}px`, fontWeight: 400 }
              : {}),
          }}
        >
          {seg.text}
        </span>
      );
    }

    const parts = seg.text.split(/(\{\{[A-Z0-9_]+\}\})/g);
    return (
      <React.Fragment key={`t-${idx}`}>
        {parts.map((part, pIdx) => {
          if (/^\{\{[A-Z0-9_]+\}\}$/.test(part)) {
            return (
              <span
                key={`v-${pIdx}`}
                className="inline-block px-1.5 py-0.5 mx-0.5 rounded text-[0.85em] font-bold border border-dashed align-baseline"
                style={{
                  color: opts.accentColor,
                  borderColor: hexToRgba(opts.accentColor, 0.45),
                  backgroundColor: hexToRgba(opts.accentColor, 0.06),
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

// ========================================================
// 1A. สคริปต์พิธีกร A4 แบบการ์ดทันสมัย (ดึงรูปแบบจาก script-builder/print/page.tsx)
// ========================================================
export function McScriptEmbeddedSheet({
  eventData,
  cues,
  settings,
  inkSaver = false,
  customHeading,
}: {
  eventData: PrintEventSummary | null;
  cues: PrintAgendaItem[];
  settings: ScriptA4Settings;
  inkSaver?: boolean;
  customHeading?: string;
}) {
  const accent = inkSaver ? '#111827' : settings.accentColor;
  const titleColor = inkSaver ? '#0f172a' : settings.titleColor;
  const mainColor = inkSaver ? '#0f172a' : settings.mainColor;
  const subColor = inkSaver ? '#475569' : settings.subColor;
  const parenColor = inkSaver ? '#334155' : settings.parenColor;

  const maxSub = Math.max(9, settings.mainFontSize - 1);
  const effectiveSub = Math.min(settings.subFontSize, maxSub);
  const effectiveDetail = Math.max(9, effectiveSub - 0.5);
  const showMediaCue = settings.showMediaCue !== false;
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

  return (
    <div className="space-y-5" style={{ fontFamily: settings.fontFamily || undefined }}>
      <header className="pb-4" style={{ borderBottom: `3px solid ${accent}` }}>
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div
              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase text-white"
              style={{ backgroundColor: accent }}
            >
              {isFuneral ? 'สคริปต์พิธีกรงานบำเพ็ญกุศลและฌาปนกิจ' : 'สคริปต์พิธีกรดำเนินรายการ (MC Script)'}
            </div>
            <h2 className="text-xl sm:text-2xl font-black leading-snug" style={{ color: titleColor }}>
              {customHeading?.trim() || eventData?.title || 'สคริปต์พิธีการ'}
            </h2>
            {deceasedName && (
              <p className="text-sm font-bold text-slate-700">อุทิศแด่: {deceasedName}</p>
            )}
            {(venueText || dateText) && (
              <p className="text-xs text-slate-600">{[dateText, venueText].filter(Boolean).join(' • ')}</p>
            )}
          </div>
          <div className="text-right shrink-0 space-y-0.5">
            <div
              className="text-xs font-black px-2.5 py-1 rounded-lg border"
              style={{
                color: accent,
                borderColor: hexToRgba(accent, 0.35),
                backgroundColor: inkSaver ? '#ffffff' : hexToRgba(accent, 0.06),
              }}
            >
              รวม {cues.length} ช่วง
            </div>
            <div className="text-[10px] text-slate-500 pt-0.5">พิมพ์เมื่อ {printedDateText}</div>
          </div>
        </div>
      </header>

      {cues.length === 0 ? (
        <div className="py-12 text-center text-xs text-slate-500 border border-dashed border-slate-300 rounded-xl">
          ยังไม่มีบล็อกสคริปต์ในงานนี้
        </div>
      ) : (
        <div className="flex flex-col" style={{ gap: `${settings.blockGapPx}px` }}>
          {cues.map((cue, idx) => {
            const rawSeq =
              Number.isFinite(Number(cue.sort_order)) && Number(cue.sort_order) > 0
                ? Number(cue.sort_order)
                : idx + 1;
            const seqLabel = settings.zeroPadSequence
              ? String(rawSeq).padStart(2, '0')
              : String(rawSeq);

            return (
              <section
                key={cue.id}
                className={`rounded-xl border overflow-hidden ${settings.avoidPageSplit ? 'break-inside-avoid' : ''}`}
                style={{
                  borderColor: hexToRgba(accent, 0.22),
                  borderLeftWidth: '5px',
                  borderLeftColor: accent,
                }}
              >
                <div
                  className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 border-b"
                  style={{
                    backgroundColor: inkSaver ? '#f8fafc' : hexToRgba(accent, 0.055),
                    borderBottomColor: hexToRgba(accent, 0.16),
                  }}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <span
                      className="min-w-[30px] h-[30px] px-1.5 rounded-lg text-white font-mono font-black text-xs flex items-center justify-center shrink-0"
                      style={{ backgroundColor: accent }}
                    >
                      {seqLabel}
                    </span>
                    <h3
                      className="font-black leading-snug break-words"
                      style={{ color: titleColor, fontSize: `${settings.titleFontSize}px` }}
                    >
                      {cue.title || `ช่วงที่ ${seqLabel}`}
                    </h3>
                  </div>

                  {(settings.showTime && cue.start_time) || (settings.showSpeaker && cue.speaker_role) ? (
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {settings.showTime && cue.start_time && (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border font-mono font-bold text-[10.5px]"
                          style={{ color: accent, borderColor: hexToRgba(accent, 0.28) }}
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

                <div className="px-4 py-3 space-y-2.5 bg-white">
                  {settings.showDetails && cue.details?.trim() && (
                    <div
                      className="px-3 py-1.5 rounded-r-lg border-l-[3px] text-slate-700 italic leading-relaxed"
                      style={{
                        fontSize: `${effectiveDetail}px`,
                        borderLeftColor: hexToRgba(accent, 0.55),
                        backgroundColor: inkSaver ? '#ffffff' : hexToRgba(accent, 0.04),
                      }}
                    >
                      <strong className="not-italic mr-1" style={{ color: accent }}>
                        [คิวเวที]
                      </strong>
                      {cue.details}
                    </div>
                  )}

                  {showMediaCue && cue.media_type && cue.media_type !== 'none' && (
                    <div
                      className="px-3 py-1.5 rounded-r-lg border-l-[3px] font-bold leading-snug"
                      style={{
                        fontSize: `${effectiveDetail}px`,
                        color: titleColor,
                        borderLeftColor: accent,
                        backgroundColor: inkSaver ? '#f8fafc' : hexToRgba(accent, 0.08),
                      }}
                    >
                      [คิวสื่อ {cue.media_type.toUpperCase()}]:{' '}
                      <span className="font-normal italic">
                        {cue.visual_audio_cue || 'เตรียมเปิดสื่อ'}
                      </span>
                    </div>
                  )}

                  <div
                    className="whitespace-pre-wrap break-words"
                    style={{
                      fontSize: `${settings.mainFontSize}px`,
                      lineHeight: settings.lineHeight,
                      color: mainColor,
                    }}
                  >
                    {cue.main_script?.trim() ? (
                      renderFormattedScriptText(cue.main_script, {
                        parenColor,
                        italicParentheses: settings.italicParentheses,
                        accentColor: accent,
                        deceasedName,
                        replaceDeceasedVar: settings.replaceDeceasedVar,
                      })
                    ) : (
                      <span className="italic text-slate-400">（ไม่มีบทพูดหลักในช่วงนี้）</span>
                    )}
                  </div>

                  {settings.showSubScript && cue.sub_script?.trim() && (
                    <div
                      className="pt-2 border-t border-dashed whitespace-pre-wrap break-words"
                      style={{
                        borderTopColor: hexToRgba(accent, 0.25),
                        fontSize: `${effectiveSub}px`,
                        lineHeight: Math.max(1.45, settings.lineHeight - 0.1),
                        color: subColor,
                      }}
                    >
                      {settings.showSubLabel && (
                        <span
                          className="inline-block mr-1.5 px-1.5 py-0.5 rounded text-[0.82em] font-bold align-baseline"
                          style={{
                            backgroundColor: inkSaver ? '#f1f5f9' : hexToRgba(subColor, 0.12),
                            color: subColor,
                          }}
                        >
                          ข้อมูลเสริม / บทสำรอง
                        </span>
                      )}
                      {renderFormattedScriptText(cue.sub_script, {
                        parenColor,
                        italicParentheses: settings.italicParentheses,
                        accentColor: accent,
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
      )}
    </div>
  );
}

// ========================================================
// 1B. สคริปต์พิธีกร A4 แบบต้นฉบับหน้า script-builder/page.tsx (Sarabun Classic)
// ========================================================
export function McScriptCueSheetEmbeddedSheet({
  eventData,
  cues,
  settings,
  inkSaver = false,
  customHeading,
}: {
  eventData: PrintEventSummary | null;
  cues: PrintAgendaItem[];
  settings: ScriptA4Settings;
  inkSaver?: boolean;
  customHeading?: string;
}) {
  const accent = inkSaver ? '#111827' : settings.accentColor;
  const titleColor = inkSaver ? '#0f172a' : settings.titleColor;
  const mainColor = inkSaver ? '#0f172a' : settings.mainColor;
  const subColor = inkSaver ? '#475569' : settings.subColor;
  const parenColor = inkSaver ? '#334155' : settings.parenColor;

  const maxSub = Math.max(9, settings.mainFontSize - 1);
  const effectiveSub = Math.min(settings.subFontSize, maxSub);
  const effectiveDetail = Math.max(10, effectiveSub);
  const italicSizePx = Math.max(10, settings.mainFontSize - 3);
  const showMediaCue = settings.showMediaCue !== false;
  const boldMain = settings.classicBoldMain !== false;

  const deceasedName = eventData?.meta_data?.deceased_name?.trim() || '';
  const headingText = customHeading?.trim() || eventData?.title || 'สคริปต์พิธีกร';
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

  // ค่าเริ่มต้นของรูปแบบนี้ใช้ TH Sarabun PSK ตามหน้า script-builder/page.tsx
  const fontStack =
    settings.fontFamily || '"TH Sarabun PSK", "TH Sarabun New", "Sarabun", serif';

  return (
    <div style={{ fontFamily: fontStack, color: mainColor }}>
      {/* หัวเอกสารตรงกลาง ขีดเส้นหนา 3px ตามต้นฉบับ */}
      <header
        className="text-center pb-4 mb-6"
        style={{ borderBottom: `3px solid ${titleColor}` }}
      >
        <h2
          className="font-bold leading-tight"
          style={{
            color: titleColor,
            fontSize: `${Math.max(20, settings.titleFontSize + 6)}px`,
          }}
        >
          {headingText}
        </h2>
        {(deceasedName || dateText || venueText) && (
          <p className="mt-1 text-slate-600" style={{ fontSize: `${effectiveSub}px` }}>
            {[deceasedName ? `อุทิศแด่ ${deceasedName}` : '', dateText, venueText]
              .filter(Boolean)
              .join(' • ')}
          </p>
        )}
      </header>

      {cues.length === 0 ? (
        <div className="py-12 text-center text-sm text-slate-500 border border-dashed border-slate-300 rounded-xl">
          ยังไม่มีข้อมูลคิวสคริปต์ในงานนี้
        </div>
      ) : (
        <div className="flex flex-col" style={{ gap: `${Math.max(12, settings.blockGapPx + 6)}px` }}>
          {cues.map((cue, idx) => {
            const rawSeq =
              Number.isFinite(Number(cue.sort_order)) && Number(cue.sort_order) > 0
                ? Number(cue.sort_order)
                : idx + 1;
            const seqLabel = settings.zeroPadSequence
              ? String(rawSeq).padStart(2, '0')
              : String(rawSeq);

            const circleSize = Math.max(30, Math.min(44, Math.round(settings.titleFontSize * 1.55)));
            const bulletSize = Math.max(10, Math.min(16, Math.round(settings.mainFontSize * 0.6)));
            const bulletTop = Math.max(
              5,
              Math.round((settings.mainFontSize * settings.lineHeight - bulletSize) / 2)
            );

            const paragraphs = (cue.main_script || '')
              .split('\n')
              .map((p) => p.trim())
              .filter(Boolean);

            return (
              <section
                key={cue.id}
                className={`relative pb-5 border-b border-slate-300 ${
                  settings.avoidPageSplit ? 'break-inside-avoid' : ''
                }`}
              >
                {/* แถวหัวบล็อก: เวลา + วงกลมเลขลำดับ + หัวข้อขีดเส้นใต้ */}
                <div className="flex items-start gap-3 mb-2.5">
                  {settings.showTime && cue.start_time && (
                    <div
                      className="px-3 py-1 font-bold whitespace-nowrap shrink-0 text-white rounded-sm"
                      style={{
                        backgroundColor: titleColor,
                        fontSize: `${Math.max(12, effectiveSub)}px`,
                      }}
                    >
                      {cue.start_time}
                    </div>
                  )}

                  <div
                    className="font-bold rounded-full flex items-center justify-center shrink-0 mt-0.5 text-white"
                    style={{
                      width: `${circleSize}px`,
                      height: `${circleSize}px`,
                      backgroundColor: accent,
                      fontSize: `${Math.max(12, Math.round(settings.titleFontSize * 0.78))}px`,
                    }}
                  >
                    {seqLabel}
                  </div>

                  <div
                    className="font-bold underline mt-0.5 leading-snug break-words"
                    style={{
                      color: titleColor,
                      fontSize: `${settings.titleFontSize}px`,
                    }}
                  >
                    {cue.title || `ช่วงที่ ${seqLabel}`}
                  </div>
                </div>

                {/* คิวเวที / ผู้รับผิดชอบ */}
                {settings.showDetails && (cue.details?.trim() || cue.responsible_person?.trim()) && (
                  <div className="mb-2.5 pl-14 sm:pl-20 pr-2">
                    <div
                      className="p-2.5 px-3.5 border-l-4 flex flex-col gap-0.5"
                      style={{
                        backgroundColor: inkSaver ? '#f8fafc' : '#f1f5f9',
                        borderLeftColor: subColor,
                        color: subColor,
                        fontSize: `${effectiveDetail}px`,
                        lineHeight: 1.35,
                      }}
                    >
                      {cue.details?.trim() && (
                        <div className="italic">
                          <span className="font-bold not-italic mr-1.5" style={{ color: titleColor }}>
                            [คิวเวที]:
                          </span>
                          {cue.details}
                        </div>
                      )}
                      {cue.responsible_person?.trim() && (
                        <div
                          className="font-bold"
                          style={{ fontSize: `${Math.max(10, effectiveDetail - 2)}px` }}
                        >
                          ผู้รับผิดชอบ: <span className="font-normal">{cue.responsible_person}</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* คิวสื่อ (Media) */}
                {showMediaCue && cue.media_type && cue.media_type !== 'none' && (
                  <div className="mb-2.5 pl-14 sm:pl-20 pr-2">
                    <div
                      className="p-2 px-3.5 border-l-4 font-bold"
                      style={{
                        backgroundColor: inkSaver ? '#f8fafc' : hexToRgba(accent, 0.08),
                        borderLeftColor: accent,
                        color: titleColor,
                        fontSize: `${effectiveDetail}px`,
                        lineHeight: 1.3,
                      }}
                    >
                      [คิวสื่อ {cue.media_type.toUpperCase()}]:{' '}
                      <span className="font-normal italic">
                        {cue.visual_audio_cue || 'เตรียมเปิดสื่อ'}
                      </span>
                    </div>
                  </div>
                )}

                {/* บทพูดหลักพร้อมจุดกลมหน้าประโยคคำพูด "..." */}
                {paragraphs.length > 0 && (
                  <div className="pl-4 sm:pl-6 mb-2">
                    <div className="flex gap-3 items-start">
                      {settings.showSpeaker && cue.speaker_role && (
                        <span
                          className="font-bold shrink-0"
                          style={{
                            color: accent,
                            fontSize: `${Math.max(13, settings.titleFontSize - 1)}px`,
                            lineHeight: settings.lineHeight,
                          }}
                        >
                          {cue.speaker_role}:
                        </span>
                      )}

                      <div
                        className={`flex-1 text-justify break-words ${boldMain ? 'font-bold' : 'font-normal'}`}
                        style={{
                          color: mainColor,
                          fontSize: `${settings.mainFontSize}px`,
                          lineHeight: settings.lineHeight,
                        }}
                      >
                        {paragraphs.map((trimmedPara, pIdx) => {
                          const startsWithQuote = /^["“]/.test(trimmedPara);
                          return (
                            <div
                              key={pIdx}
                              className={`flex items-start ${startsWithQuote ? 'gap-2.5 mb-1.5' : 'mb-1.5'}`}
                            >
                              {startsWithQuote && (
                                <div
                                  className="rounded-full shrink-0"
                                  style={{
                                    width: `${bulletSize}px`,
                                    height: `${bulletSize}px`,
                                    marginTop: `${bulletTop}px`,
                                    backgroundColor: accent,
                                  }}
                                />
                              )}
                              <div className="flex-1">
                                {renderFormattedScriptText(trimmedPara, {
                                  parenColor,
                                  italicParentheses: settings.italicParentheses,
                                  accentColor: accent,
                                  deceasedName,
                                  replaceDeceasedVar: settings.replaceDeceasedVar,
                                  italicFontSizePx: italicSizePx,
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* ข้อมูลสำรอง (Sub Script) */}
                {settings.showSubScript && cue.sub_script?.trim() && (
                  <div className="pl-12 sm:pl-20 pr-2 mt-2.5">
                    <div
                      className="border border-slate-300 p-2.5 px-3 rounded-lg whitespace-pre-wrap break-words"
                      style={{
                        backgroundColor: inkSaver ? '#ffffff' : '#f8fafc',
                        color: subColor,
                        fontSize: `${effectiveSub}px`,
                        lineHeight: Math.max(1.3, settings.lineHeight - 0.1),
                      }}
                    >
                      {settings.showSubLabel && (
                        <span className="font-bold underline mr-2">ข้อมูลสำรอง:</span>
                      )}
                      {renderFormattedScriptText(cue.sub_script, {
                        parenColor,
                        italicParentheses: settings.italicParentheses,
                        accentColor: accent,
                        deceasedName,
                        replaceDeceasedVar: settings.replaceDeceasedVar,
                      })}
                    </div>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ========================================================
// 2. รายงานสรุปการมอบทุนและสิ่งของ (ดึงรูปแบบเดิมจาก donations-report)
// ========================================================
const THAI_NUMS = ['', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า'];
const THAI_POS = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน'];

function readThaiIntGroup(numStr: string): string {
  let out = '';
  const len = numStr.length;
  for (let i = 0; i < len; i++) {
    const d = Number(numStr[i]);
    const pos = len - i - 1;
    if (d === 0) continue;
    if (pos === 1 && d === 1) out += 'สิบ';
    else if (pos === 1 && d === 2) out += 'ยี่สิบ';
    else if (pos === 0 && d === 1 && len > 1 && numStr.slice(0, -1).replace(/0/g, '').length > 0)
      out += 'เอ็ด';
    else out += THAI_NUMS[d] + THAI_POS[pos];
  }
  return out;
}

function readThaiInt(nStr: string): string {
  const cleaned = nStr.replace(/^0+/, '');
  if (!cleaned) return '';
  if (cleaned.length > 6) {
    const high = cleaned.slice(0, cleaned.length - 6);
    const low = cleaned.slice(cleaned.length - 6);
    const highText = readThaiInt(high) + 'ล้าน';
    const lowClean = low.replace(/^0+/, '');
    if (!lowClean) return highText;
    if (lowClean === '1') return highText + 'เอ็ด';
    return highText + readThaiIntGroup(lowClean);
  }
  return readThaiIntGroup(cleaned);
}

function toThaiBahtText(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return 'ศูนย์บาทถ้วน';
  const [intPart, decPart] = amount.toFixed(2).split('.');
  const bahtText = readThaiInt(intPart) || 'ศูนย์';
  const satangText = readThaiInt(decPart);
  return satangText ? `${bahtText}บาท${satangText}สตางค์` : `${bahtText}บาทถ้วน`;
}

const fmtNum = (n: number) => n.toLocaleString('th-TH', { maximumFractionDigits: 2 });

export function DonationsReportEmbeddedSheet({
  eventData,
  rows,
  showCash,
  showSignatures,
  inkSaver = false,
  customHeading,
}: {
  eventData: PrintEventSummary | null;
  rows: DonationAssignmentLike[];
  showCash: boolean;
  showSignatures: boolean;
  inkSaver?: boolean;
  customHeading?: string;
}) {
  const summary = useMemo(() => {
    let totalCash = 0;
    let totalItemQty = 0;
    const itemMap = new Map<string, { name: string; qty: number; unit: string }>();
    const orgTypeMap = new Map<string, number>();

    const items = rows
      .filter((r) => r.role_type === 'donation_recipient')
      .sort((a, b) => (a.sequence_order ?? 0) - (b.sequence_order ?? 0) || a.id.localeCompare(b.id))
      .map((item) => {
        const extra = item.extra_details || {};
        const att = item.event_attendees;
        const orgName =
          extra.org_name?.trim() ||
          att?.organization?.trim() ||
          item.group_name?.trim() ||
          att?.fullname?.trim() ||
          'ไม่ระบุหน่วยงาน';
        const orgType = extra.org_type?.trim() || 'ไม่ระบุประเภท';
        orgTypeMap.set(orgType, (orgTypeMap.get(orgType) || 0) + 1);

        const repFullname = `${att?.prefix || ''}${att?.fullname || ''}`.trim();
        const showRep = Boolean(repFullname && repFullname !== orgName);
        const locationText = [
          extra.district?.trim() ? `อ.${extra.district.trim()}` : '',
          extra.province?.trim() ? `จ.${extra.province.trim()}` : '',
        ]
          .filter(Boolean)
          .join(' ');

        const cash = parseCashAmount(extra);
        const donated = parseDonatedItems(extra);
        totalCash += cash;
        for (const it of donated) {
          totalItemQty += it.qty;
          const unit = (it.unit || 'ชิ้น').trim();
          const key = `${it.name.toLowerCase()}__${unit.toLowerCase()}`;
          const prev = itemMap.get(key);
          if (prev) prev.qty += it.qty;
          else itemMap.set(key, { name: it.name, qty: it.qty, unit });
        }

        return {
          id: item.id,
          orgName,
          orgType: extra.org_type?.trim() || '',
          affiliation: extra.affiliation?.trim() || '',
          locationText,
          repName: showRep ? repFullname : '',
          repPosition: showRep ? att?.position?.trim() || '' : '',
          sourceNote: extra.source_note?.trim() || '',
          cash,
          donated,
        };
      });

    return {
      items,
      totalCash,
      totalItemQty,
      itemTotals: Array.from(itemMap.values()),
      orgTypeCounts: Array.from(orgTypeMap.entries()),
    };
  }, [rows]);

  return (
    <div className="space-y-5">
      <header className="border-b-2 border-[#0a1128] pb-3 flex items-start justify-between gap-4">
        <div className="space-y-1">
          <div
            className="inline-block px-2.5 py-0.5 rounded-full text-[9.5px] font-bold tracking-wider uppercase text-white"
            style={{ backgroundColor: inkSaver ? '#0f172a' : '#0f766e' }}
          >
            รายงานสรุปยอดมอบทุนและสิ่งของเพื่อสาธารณกุศล
          </div>
          <h2 className="text-xl font-black text-slate-900 leading-snug">
            {customHeading?.trim() || eventData?.title || 'งานบำเพ็ญกุศลและพิธีฌาปนกิจ'}
          </h2>
          {eventData?.meta_data?.deceased_name && (
            <p className="text-xs font-bold text-slate-700">
              อุทิศแด่: {eventData.meta_data.deceased_name}
            </p>
          )}
        </div>
        <div className="text-right text-[10.5px] text-slate-500 shrink-0">
          <div className="font-bold text-slate-700">วันที่พิมพ์</div>
          <div>
            {new Date().toLocaleDateString('th-TH', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}
          </div>
        </div>
      </header>

      <section className={`grid gap-3 ${showCash ? 'grid-cols-3' : 'grid-cols-2'}`}>
        <div className="rounded-xl border border-slate-300 bg-slate-50 p-3 break-inside-avoid">
          <div className="text-[10.5px] font-bold text-slate-500">จำนวนหน่วยงานรับมอบ</div>
          <div className="text-xl font-black font-mono text-slate-900">
            {summary.items.length}{' '}
            <span className="text-[11px] font-sans font-bold text-slate-600">หน่วยงาน</span>
          </div>
          {summary.orgTypeCounts.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-1.5">
              {summary.orgTypeCounts.map(([type, count]) => (
                <span
                  key={type}
                  className="text-[9.5px] px-1.5 py-0.5 rounded bg-white border border-slate-300 text-slate-700 font-bold"
                >
                  {type} {count}
                </span>
              ))}
            </div>
          )}
        </div>

        {showCash && (
          <div
            className="rounded-xl border p-3 break-inside-avoid"
            style={{
              borderColor: inkSaver ? '#94a3b8' : 'rgba(15, 118, 110, 0.35)',
              backgroundColor: inkSaver ? '#ffffff' : 'rgba(240, 253, 250, 0.9)',
            }}
          >
            <div className="text-[10.5px] font-bold text-teal-900">ยอดเงินมอบทุนรวมทั้งสิ้น</div>
            <div className="text-xl font-black font-mono text-slate-900">
              {fmtNum(summary.totalCash)}{' '}
              <span className="text-[11px] font-sans font-bold text-teal-800">บาท</span>
            </div>
            <div className="text-[9.5px] text-slate-700 mt-1 font-semibold leading-snug">
              ({toThaiBahtText(summary.totalCash)})
            </div>
          </div>
        )}

        <div
          className="rounded-xl border p-3 break-inside-avoid"
          style={{
            borderColor: inkSaver ? '#94a3b8' : 'rgba(180, 83, 9, 0.35)',
            backgroundColor: inkSaver ? '#ffffff' : 'rgba(255, 251, 235, 0.85)',
          }}
        >
          <div className="text-[10.5px] font-bold text-amber-900">ยอดสิ่งของที่มอบรวม</div>
          <div className="text-xl font-black font-mono text-slate-900">
            {fmtNum(summary.totalItemQty)}{' '}
            <span className="text-[11px] font-sans font-bold text-slate-700">หน่วย</span>
          </div>
          {summary.itemTotals.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-1.5">
              {summary.itemTotals.map((agg) => (
                <span
                  key={`${agg.name}-${agg.unit}`}
                  className="text-[9.5px] px-1.5 py-0.5 rounded bg-white border border-slate-300 text-slate-800 font-bold"
                >
                  {agg.name} {fmtNum(agg.qty)} {agg.unit}
                </span>
              ))}
            </div>
          )}
        </div>
      </section>

      <table className="w-full border-collapse text-[10.5px]">
        <thead>
          <tr className="bg-[#0a1128] text-white">
            <th className="py-2 px-1.5 border border-[#0a1128] text-center w-9">ที่</th>
            <th className="py-2 px-2.5 border border-[#0a1128] text-left">
              หน่วยงาน / สังกัด / ที่ตั้ง / ผู้รับมอบ
            </th>
            {showCash && (
              <th className="py-2 px-2 border border-[#0a1128] text-right w-24 whitespace-nowrap">
                จำนวนเงิน (บาท)
              </th>
            )}
            <th className="py-2 px-2 border border-[#0a1128] text-left w-36">สิ่งของที่มอบ</th>
            {showSignatures && (
              <th className="py-2 px-1.5 border border-[#0a1128] text-center w-20 whitespace-nowrap">
                ลงชื่อรับมอบ
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {summary.items.length === 0 ? (
            <tr>
              <td
                colSpan={2 + (showCash ? 1 : 0) + 1 + (showSignatures ? 1 : 0)}
                className="py-10 text-center border border-slate-300 text-slate-500"
              >
                ยังไม่มีรายการหน่วยงานรับมอบในงานนี้
              </td>
            </tr>
          ) : (
            summary.items.map((row, idx) => (
              <tr key={row.id} className={idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                <td className="py-2 px-1.5 border border-slate-300 text-center font-mono font-bold align-top">
                  {idx + 1}
                </td>
                <td className="py-2 px-2.5 border border-slate-300 align-top space-y-0.5">
                  <div className="font-bold text-slate-900 leading-snug">
                    {row.orgName}
                    {row.orgType && (
                      <span className="ml-1.5 text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-700">
                        {row.orgType}
                      </span>
                    )}
                  </div>
                  {(row.affiliation || row.locationText) && (
                    <div className="text-[9.5px] text-slate-600">
                      {[row.affiliation, row.locationText].filter(Boolean).join(' • ')}
                    </div>
                  )}
                  {row.repName && (
                    <div className="text-[9.5px] text-slate-700">
                      ผู้รับมอบ: <span className="font-semibold">{row.repName}</span>
                      {row.repPosition ? ` (${row.repPosition})` : ''}
                    </div>
                  )}
                  {row.sourceNote && (
                    <div className="text-[9px] text-slate-500 italic">หมายเหตุ: {row.sourceNote}</div>
                  )}
                </td>
                {showCash && (
                  <td className="py-2 px-2 border border-slate-300 text-right font-mono font-bold align-top whitespace-nowrap">
                    {row.cash > 0 ? fmtNum(row.cash) : '-'}
                  </td>
                )}
                <td className="py-2 px-2 border border-slate-300 align-top">
                  {row.donated.length > 0 ? (
                    <ul className="space-y-0.5">
                      {row.donated.map((it, i) => (
                        <li key={`${row.id}-it-${i}`} className="flex justify-between gap-2">
                          <span>{it.name}</span>
                          <span className="font-mono font-bold whitespace-nowrap">
                            {fmtNum(it.qty)} {it.unit}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <span className="text-slate-400">-</span>
                  )}
                </td>
                {showSignatures && (
                  <td className="py-2 px-1.5 border border-slate-300 align-bottom text-center">
                    <div className="border-b border-dotted border-slate-400 h-5 mx-1" />
                  </td>
                )}
              </tr>
            ))
          )}
        </tbody>
        {summary.items.length > 0 && (
          <tfoot>
            <tr className="bg-slate-100 font-black text-slate-900">
              <td colSpan={2} className="py-2 px-2.5 border border-slate-400 text-right">
                รวมทั้งสิ้น ({summary.items.length} หน่วยงาน)
              </td>
              {showCash && (
                <td className="py-2 px-2 border border-slate-400 text-right font-mono whitespace-nowrap">
                  {fmtNum(summary.totalCash)}
                </td>
              )}
              <td
                className="py-2 px-2 border border-slate-400 text-[9.5px]"
                colSpan={showSignatures ? 2 : 1}
              >
                {summary.itemTotals.length > 0
                  ? summary.itemTotals.map((agg) => `${agg.name} ${fmtNum(agg.qty)} ${agg.unit}`).join(' • ')
                  : 'ไม่มีสิ่งของ'}
              </td>
            </tr>
          </tfoot>
        )}
      </table>

      {showSignatures && (
        <footer className="pt-8 grid grid-cols-3 gap-4 text-center text-[10.5px] break-inside-avoid">
          {['ผู้จัดทำรายงาน', 'ผู้ตรวจสอบ', 'ตัวแทนเจ้าภาพ'].map((roleLabel) => (
            <div key={roleLabel} className="space-y-1.5">
              <div className="pt-5 border-b border-dotted border-slate-500 mx-2" />
              <div className="text-slate-600">( ................................................ )</div>
              <div className="font-bold text-slate-800">{roleLabel}</div>
              <div className="text-[9.5px] text-slate-500">วันที่ ...... / ...... / ......</div>
            </div>
          ))}
        </footer>
      )}
    </div>
  );
}

// ========================================================
// 3. เอกสารอ่านพิธีกร (ประวัติ / สำนึกในพระมหากรุณาธิคุณ / บทอาลัย)
// ========================================================
export function CeremonyDocsPrintSheet({
  eventData,
  fontSizePx,
}: {
  eventData: PrintEventSummary | null;
  fontSizePx: number;
}) {
  const docs = eventData?.meta_data?.documents || {};
  const sections = [
    { key: 'bio', title: 'ประวัติผู้วายชนม์', body: docs.bio || eventData?.meta_data?.short_bio || '' },
    { key: 'royal_grace', title: 'สำนึกในพระมหากรุณาธิคุณ', body: docs.royal_grace || '' },
    { key: 'eulogy', title: 'บทอาลัย', body: docs.eulogy || '' },
  ].filter((s) => s.body.trim() !== '');

  return (
    <div className="space-y-5">
      <header className="border-b-2 border-[#0a1128] pb-3">
        <div className="inline-block px-2.5 py-0.5 rounded-full text-[9.5px] font-bold tracking-wider uppercase text-white bg-[#0a1128]">
          เอกสารประกอบพิธี (ฉบับอ่าน A4)
        </div>
        <h2 className="text-xl font-black text-slate-900 mt-1">
          {eventData?.meta_data?.deceased_name || eventData?.title || 'เอกสารงานพิธี'}
        </h2>
      </header>

      {sections.length === 0 ? (
        <div className="py-12 text-center text-xs text-slate-500 border border-dashed border-slate-300 rounded-xl">
          ยังไม่มีเนื้อหาประวัติ / สำนึกในพระมหากรุณาธิคุณ / บทอาลัย (เพิ่มได้ที่แท็บเอกสารอ่านในหน้า MC Live)
        </div>
      ) : (
        sections.map((sec) => (
          <section key={sec.key} className="space-y-2 border-l-4 border-[#0f766e] pl-4 py-1">
            <h3 className="text-base font-black text-[#0a1128]">{sec.title}</h3>
            <div
              className="whitespace-pre-wrap text-slate-800 leading-[1.85]"
              style={{ fontSize: `${fontSizePx}px` }}
            >
              {sec.body}
            </div>
          </section>
        ))
      )}
    </div>
  );
}

// ========================================================
// 4. ภาพการ์ดเชิญจริง (หน้าปก & ด้านใน)
// ========================================================
export function InvitationCardPrintSheet({
  eventData,
}: {
  eventData: PrintEventSummary | null;
}) {
  const frontUrl = eventData?.meta_data?.card_front_url;
  const insideUrl = eventData?.meta_data?.card_inside_url;
  const cards = [
    frontUrl ? { url: frontUrl, label: 'ด้านหน้าปกการ์ดเชิญ' } : null,
    insideUrl ? { url: insideUrl, label: 'ด้านในการ์ดเชิญ (กำหนดการ)' } : null,
  ].filter(Boolean) as { url: string; label: string }[];

  return (
    <div className="space-y-5">
      <header className="border-b-2 border-[#0a1128] pb-3">
        <div className="inline-block px-2.5 py-0.5 rounded-full text-[9.5px] font-bold tracking-wider uppercase text-white bg-[#92400e]">
          สำเนาภาพการ์ดเชิญจริง
        </div>
        <h2 className="text-xl font-black text-slate-900 mt-1">
          {eventData?.title || 'การ์ดเชิญร่วมพิธีบำเพ็ญกุศล'}
        </h2>
      </header>

      {cards.length === 0 ? (
        <div className="py-12 text-center text-xs text-slate-500 border border-dashed border-slate-300 rounded-xl">
          ยังไม่ได้อัปโหลดภาพการ์ดเชิญจริงในหน้าจัดการบทบาท
        </div>
      ) : (
        <div className={`grid gap-4 ${cards.length > 1 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
          {cards.map((c) => (
            <figure
              key={c.label}
              className="rounded-xl border border-slate-300 p-3 bg-slate-50/50 break-inside-avoid text-center space-y-2"
            >
              <img
                src={c.url}
                alt={c.label}
                loading="eager"
                decoding="sync"
                className="w-full max-h-[190mm] object-contain mx-auto rounded-lg border border-slate-200 bg-white"
              />
              <figcaption className="text-xs font-bold text-[#0a1128]">{c.label}</figcaption>
            </figure>
          ))}
        </div>
      )}
    </div>
  );
}