// src/components/association/ThemeColorEditor.tsx
'use client';

import { AlertTriangle, Check, Palette } from 'lucide-react';
import type { AssociationTheme } from '@/lib/association/theme-utils';
import { getReadableTextColor } from '@/lib/association/theme-utils';
import {
  THEME_PRESETS,
  getContrastRatio,
  isDarkBackground,
  type LogoBgMode,
} from '@/lib/association/theme-presets';
import { LogoAvatar } from './LogoAvatar';

interface ThemeColorEditorProps {
  presetKey: string;
  theme: AssociationTheme;
  assocName: string;
  logoUrl?: string | null;
  logoBgMode: LogoBgMode;
  disabled?: boolean;
  onChange: (next: { presetKey: string; theme: AssociationTheme }) => void;
}

const COLOR_FIELDS: Array<{ key: keyof AssociationTheme; label: string; hint: string }> = [
  { key: 'bgPrimary', label: '1. สีพื้นหลังหลัก', hint: 'พื้นหลังหน้าเว็บและแดชบอร์ด' },
  { key: 'bgModal', label: '2. สีพื้นหลัง Modal / Card', hint: 'กล่องฟอร์มและหน้าต่างแจ้งเตือน' },
  { key: 'borderAccent', label: '3. สีเส้น / ขอบเน้น', hint: 'ขอบการ์ด Active, Badge และไอคอนเน้น' },
  { key: 'btnPrimary', label: '4. สีปุ่มหลัก', hint: 'ปุ่มบันทึก, ลงทะเบียน, ยืนยัน' },
];

export function ThemeColorEditor({
  presetKey,
  theme,
  assocName,
  logoUrl,
  logoBgMode,
  disabled = false,
  onChange,
}: ThemeColorEditorProps) {
  const bgContrast = getContrastRatio(theme.bgPrimary, '#FFFFFF');
  const modalContrast = getContrastRatio(theme.bgModal, '#FFFFFF');
  const btnTextColor = getReadableTextColor(theme.btnPrimary);
  const btnContrast = getContrastRatio(theme.btnPrimary, btnTextColor);
  const bgLooksLight = !isDarkBackground(theme.bgPrimary);

  return (
    <div className="space-y-6">
      {/* Presets */}
      <div>
        <div className="mb-2 flex items-center gap-2 text-sm font-medium text-white">
          <Palette className="h-4 w-4 text-[var(--assoc-border,#98FB98)]" />
          ชุดสีแนะนำ (Presets)
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {THEME_PRESETS.map((preset) => {
            const active = presetKey === preset.key;
            return (
              <button
                key={preset.key}
                type="button"
                disabled={disabled}
                onClick={() =>
                  onChange({
                    presetKey: preset.key,
                    theme: {
                      bgPrimary: preset.bgPrimary,
                      bgModal: preset.bgModal,
                      borderAccent: preset.borderAccent,
                      btnPrimary: preset.btnPrimary,
                    },
                  })
                }
                className={`flex items-start justify-between rounded-xl border p-3 text-left transition ${
                  active
                    ? 'border-[#98FB98] bg-[#002B49]/90 ring-1 ring-[#98FB98]/50'
                    : 'border-white/15 bg-[#0B1528]/70 hover:border-cyan-300/60'
                } disabled:cursor-not-allowed disabled:opacity-60`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    {preset.labelTh}
                    {active && <Check className="h-4 w-4 text-[#98FB98]" />}
                  </div>
                  <p className="text-xs text-slate-300">{preset.descTh}</p>
                  <div className="mt-2 flex items-center gap-1.5">
                    {[preset.bgPrimary, preset.bgModal, preset.borderAccent, preset.btnPrimary].map(
                      (hex, idx) => (
                        <span
                          key={idx}
                          className="h-4 w-6 rounded border border-white/25"
                          style={{ backgroundColor: hex }}
                          title={hex}
                        />
                      )
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4 Custom Color Inputs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {COLOR_FIELDS.map(({ key, label, hint }) => (
          <div
            key={key}
            className="rounded-xl border border-white/15 bg-[#0B1528]/60 p-3"
          >
            <label className="block text-sm font-medium text-white">{label}</label>
            <p className="mb-2 text-xs text-slate-300">{hint}</p>
            <div className="flex items-center gap-2">
              <input
                type="color"
                disabled={disabled}
                value={theme[key]}
                onChange={(e) =>
                  onChange({
                    presetKey: 'custom',
                    theme: { ...theme, [key]: e.target.value.toUpperCase() },
                  })
                }
                className="h-10 w-12 cursor-pointer rounded-lg border border-white/20 bg-transparent p-0.5 disabled:cursor-not-allowed"
              />
              <input
                type="text"
                disabled={disabled}
                maxLength={7}
                value={theme[key]}
                onChange={(e) => {
                  const raw = e.target.value.trim();
                  onChange({
                    presetKey: 'custom',
                    theme: { ...theme, [key]: raw.startsWith('#') ? raw : `#${raw}` },
                  });
                }}
                placeholder="#0A1128"
                className="h-10 flex-1 rounded-lg border border-white/20 bg-[#0a1128] px-3 font-mono text-sm uppercase text-white focus:border-cyan-300 focus:outline-none disabled:opacity-60"
              />
            </div>
          </div>
        ))}
      </div>

      {/* Contrast Warnings */}
      {(bgContrast < 4.5 || modalContrast < 4.5 || bgLooksLight) && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-400/60 bg-amber-500/10 p-3 text-xs text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
          <div className="space-y-1">
            {bgLooksLight && (
              <p>สีพื้นหลังหลักค่อนข้างสว่าง อาจทำให้ตัวอักษรสีขาวอ่านยาก แนะนำให้เลือกโทนสีเข้ม</p>
            )}
            {bgContrast < 4.5 && (
              <p>
                อัตราส่วนความคมชัดของพื้นหลังหลักกับตัวอักษรขาวอยู่ที่ {bgContrast}:1 (ต่ำกว่าเกณฑ์แนะนำ 4.5:1)
              </p>
            )}
            {modalContrast < 4.5 && (
              <p>
                อัตราส่วนความคมชัดของ Modal กับตัวอักษรขาวอยู่ที่ {modalContrast}:1 (ต่ำกว่าเกณฑ์แนะนำ 4.5:1)
              </p>
            )}
          </div>
        </div>
      )}

      {/* Live Preview */}
      <div className="rounded-2xl border border-white/15 p-4" style={{ backgroundColor: theme.bgPrimary }}>
        <div className="mb-3 flex items-center justify-between text-xs text-slate-300">
          <span>ตัวอย่างการแสดงผลจริง (Live Preview)</span>
          <span>Button Contrast: {btnContrast}:1</span>
        </div>

        <div
          className="rounded-xl border p-4 shadow-lg"
          style={{ backgroundColor: theme.bgModal, borderColor: theme.borderAccent }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <LogoAvatar src={logoUrl} alt={assocName || 'Logo'} mode={logoBgMode} sizeClass="h-12 w-12" />
              <div>
                <p className="text-sm font-semibold text-white">
                  {assocName || 'ชื่อสมาคมตัวอย่าง'}
                </p>
                <span
                  className="mt-0.5 inline-block rounded-full border px-2 py-0.5 text-[11px] font-medium"
                  style={{ borderColor: theme.borderAccent, color: theme.borderAccent }}
                >
                  ปีบัญชี 2569 • ออนไลน์
                </span>
              </div>
            </div>

            <button
              type="button"
              className="rounded-lg px-4 py-2 text-sm font-semibold shadow transition"
              style={{ backgroundColor: theme.btnPrimary, color: btnTextColor }}
            >
              ตัวอย่างปุ่มหลัก
            </button>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/15 pt-3 text-xs sm:grid-cols-3">
            <div>
              <span className="text-slate-300">สมาชิกคงเหลือ</span>
              <p className="mt-0.5 text-base font-semibold text-white">342 คน</p>
            </div>
            <div>
              <span className="text-slate-300">เงินคงเหลือรวม</span>
              <p className="mt-0.5 text-base font-semibold text-white">128,450.00</p>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <span className="text-slate-300">สลิปรอตรวจสอบ</span>
              <p className="mt-0.5 text-base font-semibold" style={{ color: theme.borderAccent }}>
                4 รายการ
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}