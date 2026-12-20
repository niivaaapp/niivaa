'use client';

import React from 'react';
import { Palette, Type, RotateCcw } from 'lucide-react';
import {
  SCRIPT_COLOR_PRESETS,
  SCRIPT_FONT_OPTIONS,
  DEFAULT_SCRIPT_A4_SETTINGS,
  type ScriptA4Settings,
  type ScriptColorPreset,
} from '@/components/print/sheets/EmbeddedDocumentSheets';

interface ScriptA4InspectorPanelProps {
  settings: ScriptA4Settings;
  onChange: React.Dispatch<React.SetStateAction<ScriptA4Settings>>;
  hasDeceasedName: boolean;
  isClassicMode: boolean;
  onPageMarginSync?: (mm: number) => void;
}

export default function ScriptA4InspectorPanel({
  settings,
  onChange,
  hasDeceasedName,
  isClassicMode,
  onPageMarginSync,
}: ScriptA4InspectorPanelProps) {
  const maxSubFontSize = Math.max(9, settings.mainFontSize - 1);
  const effectiveSubFontSize = Math.min(settings.subFontSize, maxSubFontSize);

  const updateSetting = <K extends keyof ScriptA4Settings>(
    key: K,
    value: ScriptA4Settings[K]
  ) => {
    onChange((prev) => {
      const next = { ...prev, [key]: value };
      if (key === 'mainFontSize') {
        const cap = Math.max(9, Number(value) - 1);
        if (next.subFontSize > cap) next.subFontSize = cap;
      }
      return next;
    });
    if (key === 'pageMarginMm' && onPageMarginSync) {
      onPageMarginSync(Number(value));
    }
  };

  const applyPreset = (preset: ScriptColorPreset) => {
    onChange((prev) => ({
      ...prev,
      accentColor: preset.accentColor,
      titleColor: preset.titleColor,
      mainColor: preset.mainColor,
      subColor: preset.subColor,
      parenColor: preset.parenColor,
      ...(preset.extraSettings || {}),
    }));
  };

  return (
    <div className="space-y-3 pt-2.5 border-t border-cyan-500/25">
      <div className="flex items-center justify-between gap-2">
        <span className="font-black text-cyan-300 text-[11px] flex items-center gap-1">
          <Palette size={12} className="text-amber-400" />
          ตั้งค่าสคริปต์ (สี / ฟอนต์ / ขนาด)
        </span>
        <button
          type="button"
          onClick={() => onChange(DEFAULT_SCRIPT_A4_SETTINGS)}
          className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-white/10 text-[9.5px] font-bold flex items-center gap-1"
          title="รีเซ็ตค่าสี ฟอนต์ และขนาดเป็นค่าเริ่มต้น"
        >
          <RotateCcw size={10} /> รีเซ็ต
        </button>
      </div>

      {/* ธีมสีด่วน (4 ธีมเดิม + ต้นฉบับ Sarabun) */}
      <div className="flex flex-wrap gap-1">
        {SCRIPT_COLOR_PRESETS.map((preset) => {
          const isSelected =
            settings.accentColor.toLowerCase() === preset.accentColor.toLowerCase() &&
            settings.mainColor.toLowerCase() === preset.mainColor.toLowerCase();
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset)}
              className={`px-2 py-1 rounded-lg border text-[9.5px] font-bold flex items-center gap-1 transition-all ${
                isSelected
                  ? 'bg-white/15 border-cyan-400 text-white'
                  : 'bg-black/45 border-white/10 text-slate-300 hover:border-white/30'
              }`}
            >
              <span
                className="w-2.5 h-2.5 rounded-full border border-white/30 shrink-0"
                style={{ backgroundColor: preset.accentColor }}
              />
              {preset.name}
            </button>
          );
        })}
      </div>

      {/* เลือกฟอนต์ */}
      <div className="space-y-1">
        <label className="text-[10px] font-bold text-slate-300 flex items-center gap-1">
          <Type size={11} className="text-cyan-400" /> รูปแบบฟอนต์
        </label>
        <select
          value={settings.fontFamily || ''}
          onChange={(e) => updateSetting('fontFamily', e.target.value)}
          className="w-full bg-black/60 border border-white/15 rounded-lg px-2 py-1.5 text-[10.5px] text-white outline-none focus:border-cyan-400"
        >
          {SCRIPT_FONT_OPTIONS.map((f) => (
            <option key={f.id} value={f.value}>
              {f.label}
            </option>
          ))}
        </select>
        <p className="text-[9px] text-slate-500">
          * ฟอนต์ TH Sarabun PSK/New ใช้ฟอนต์ที่ติดตั้งอยู่ในเครื่อง
        </p>
      </div>

      {/* สไลเดอร์ขนาดฟอนต์และระยะบรรทัด */}
      <div className="space-y-2 bg-black/35 p-2.5 rounded-xl border border-white/10">
        <div className="space-y-0.5">
          <div className="flex justify-between text-[10px]">
            <span className="text-slate-300 font-bold">หัวข้อบล็อก</span>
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

        <div className="space-y-0.5">
          <div className="flex justify-between text-[10px]">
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

        <div className="space-y-0.5">
          <div className="flex justify-between text-[10px]">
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

        <div className="space-y-0.5">
          <div className="flex justify-between text-[10px]">
            <span className="text-slate-300 font-bold">ระยะบรรทัด</span>
            <span className="font-mono text-slate-200 font-bold">{settings.lineHeight.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min={1.3}
            max={2.2}
            step={0.05}
            value={settings.lineHeight}
            onChange={(e) => updateSetting('lineHeight', Number(e.target.value))}
            className="w-full accent-teal-400 cursor-pointer"
          />
        </div>

        <div className="space-y-0.5">
          <div className="flex justify-between text-[10px]">
            <span className="text-slate-300 font-bold">ระยะห่างระหว่างบล็อก</span>
            <span className="font-mono text-slate-200 font-bold">{settings.blockGapPx}px</span>
          </div>
          <input
            type="range"
            min={6}
            max={32}
            step={2}
            value={settings.blockGapPx}
            onChange={(e) => updateSetting('blockGapPx', Number(e.target.value))}
            className="w-full accent-teal-400 cursor-pointer"
          />
        </div>

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <span className="text-[10px] text-slate-300 font-bold">ขอบสคริปต์ A4</span>
          <select
            value={settings.pageMarginMm}
            onChange={(e) => updateSetting('pageMarginMm', Number(e.target.value))}
            className="bg-slate-900 border border-white/15 rounded-lg px-2 py-0.5 text-[10px] text-white outline-none focus:border-cyan-400"
          >
            <option value={8}>แคบ (8mm)</option>
            <option value={12}>มาตรฐาน (12mm)</option>
            <option value={16}>กว้าง (16mm)</option>
          </select>
        </div>
      </div>

      {/* ตัวเลือกสี 5 ส่วน */}
      <div className="grid grid-cols-1 gap-1.5">
        {[
          { key: 'accentColor' as const, label: 'แถบเน้น / เลขลำดับ / จุดกลม' },
          { key: 'titleColor' as const, label: 'หัวข้อบล็อก / กล่องเวลา' },
          { key: 'mainColor' as const, label: 'สคริปต์หลัก' },
          { key: 'subColor' as const, label: 'Sub script / คิวเวที' },
          { key: 'parenColor' as const, label: 'ข้อความในวงเล็บ' },
        ].map((c) => (
          <label
            key={c.key}
            className="flex items-center gap-2 bg-black/35 border border-white/10 rounded-lg px-2 py-1 cursor-pointer hover:border-white/25"
          >
            <input
              type="color"
              value={settings[c.key]}
              onChange={(e) => updateSetting(c.key, e.target.value)}
              className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer shrink-0 p-0"
            />
            <span className="text-[10px] font-bold text-slate-200 flex-1 truncate">{c.label}</span>
            <span className="text-[9px] font-mono text-slate-400 uppercase">{settings[c.key]}</span>
          </label>
        ))}
      </div>

      {/* สวิตช์แสดงผลเฉพาะสคริปต์ */}
      <div className="space-y-1 text-[10.5px]">
        {[
          { key: 'italicParentheses' as const, label: 'ข้อความใน (...) เป็นตัวเอียง' },
          { key: 'showSubScript' as const, label: 'แสดง Sub script' },
          { key: 'showSubLabel' as const, label: 'แสดงป้ายกำกับข้อมูลสำรอง' },
          { key: 'showDetails' as const, label: 'แสดงคิวเวที (details)' },
          { key: 'showTime' as const, label: 'แสดงเวลาเริ่ม' },
          { key: 'showSpeaker' as const, label: 'แสดงชื่อผู้พูด (MC)' },
          { key: 'zeroPadSequence' as const, label: 'เลขลำดับ 01, 02' },
          { key: 'avoidPageSplit' as const, label: 'กันบล็อกขาดข้ามหน้า' },
        ].map((opt) => (
          <label key={opt.key} className="flex items-center justify-between gap-2 py-0.5 cursor-pointer text-slate-200">
            <span className="truncate">{opt.label}</span>
            <input
              type="checkbox"
              checked={Boolean(settings[opt.key])}
              onChange={(e) => updateSetting(opt.key, e.target.checked)}
              className="accent-teal-400 shrink-0"
            />
          </label>
        ))}

        <label className="flex items-center justify-between gap-2 py-0.5 cursor-pointer text-slate-200">
          <span className="truncate">แสดงคิวสื่อ (Media)</span>
          <input
            type="checkbox"
            checked={settings.showMediaCue !== false}
            onChange={(e) => updateSetting('showMediaCue', e.target.checked)}
            className="accent-teal-400 shrink-0"
          />
        </label>

        {isClassicMode && (
          <label className="flex items-center justify-between gap-2 py-0.5 cursor-pointer text-amber-200">
            <span className="truncate">บทพูดหลักตัวหนา (แบบต้นฉบับ)</span>
            <input
              type="checkbox"
              checked={settings.classicBoldMain !== false}
              onChange={(e) => updateSetting('classicBoldMain', e.target.checked)}
              className="accent-amber-400 shrink-0"
            />
          </label>
        )}

        {hasDeceasedName && (
          <label className="flex items-center justify-between gap-2 py-0.5 cursor-pointer text-amber-200">
            <span className="truncate">แทนที่ชื่อผู้วายชนม์</span>
            <input
              type="checkbox"
              checked={settings.replaceDeceasedVar}
              onChange={(e) => updateSetting('replaceDeceasedVar', e.target.checked)}
              className="accent-amber-400 shrink-0"
            />
          </label>
        )}
      </div>

      <p className="text-[9.5px] text-slate-400 bg-cyan-950/30 border border-cyan-500/20 rounded-lg p-1.5 leading-snug">
        การปรับค่านี้จะถูกบันทึกและซิงก์กับหน้า <strong className="text-cyan-300">script-builder/print</strong> อัตโนมัติ
      </p>
    </div>
  );
}