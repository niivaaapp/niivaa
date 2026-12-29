// components/association/ThemeColorEditor.tsx
'use client';

import { AlertTriangle, Check, Palette } from 'lucide-react';
import {
  getReadableTextColor,
  normalizeHexColor,
  suggestReadableTextColor,
  type AssociationTheme,
} from '@/lib/association/theme-utils';
import {
  THEME_PRESETS,
  getContrastRatio,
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

type ThemeColorKey =
  | 'bgPrimary'
  | 'bgModal'
  | 'borderAccent'
  | 'btnPrimary'
  | 'textPrimary'
  | 'textModal';

const COLOR_DEFAULTS: Record<ThemeColorKey, string> = {
  bgPrimary: '#0A1128',
  bgModal: '#002B49',
  borderAccent: '#98FB98',
  btnPrimary: '#008080',
  textPrimary: '#FFFFFF',
  textModal: '#FFFFFF',
};

const COLOR_FIELDS: Array<{
  key: ThemeColorKey;
  label: string;
  hint: string;
  placeholder: string;
  isTextColor?: boolean;
}> = [
  {
    key: 'bgPrimary',
    label: '1. สีพื้นหลังหลัก',
    hint: 'พื้นหลังหน้าเว็บและแดชบอร์ด',
    placeholder: '#0A1128',
  },
  {
    key: 'bgModal',
    label: '2. สีพื้นหลัง Modal / Card',
    hint: 'กล่องฟอร์มและหน้าต่างแจ้งเตือน',
    placeholder: '#002B49',
  },
  {
    key: 'borderAccent',
    label: '3. สีเส้น / ขอบเน้น',
    hint: 'ขอบการ์ด Active, Badge และไอคอนเน้น',
    placeholder: '#98FB98',
  },
  {
    key: 'btnPrimary',
    label: '4. สีปุ่มหลัก',
    hint: 'ปุ่มบันทึก, ลงทะเบียน, ยืนยัน',
    placeholder: '#008080',
  },
  {
    key: 'textPrimary',
    label: '5. สีฟ้อนต์หน้าเว็บทั่วไป',
    hint: 'ข้อความและหัวข้อบนพื้นหลังหน้าเว็บและแดชบอร์ด',
    placeholder: '#FFFFFF',
    isTextColor: true,
  },
  {
    key: 'textModal',
    label: '6. สีฟ้อนต์ใน Modal / Card',
    hint: 'ข้อความในกล่องฟอร์ม การ์ดข้อมูล และหน้าต่างแจ้งเตือน',
    placeholder: '#FFFFFF',
    isTextColor: true,
  },
];

const TEXT_SWATCHES = ['#FFFFFF', '#F8FAFC', '#E2E8F0', '#FEF3C7', '#0A1128', '#1E293B'] as const;

export function ThemeColorEditor({
  presetKey,
  theme,
  assocName,
  logoUrl,
  logoBgMode,
  disabled = false,
  onChange,
}: ThemeColorEditorProps) {
  const getRawColor = (key: ThemeColorKey): string => theme[key] ?? COLOR_DEFAULTS[key];

  const safeBgPrimary = normalizeHexColor(getRawColor('bgPrimary'), COLOR_DEFAULTS.bgPrimary);
  const safeBgModal = normalizeHexColor(getRawColor('bgModal'), COLOR_DEFAULTS.bgModal);
  const safeBorderAccent = normalizeHexColor(
    getRawColor('borderAccent'),
    COLOR_DEFAULTS.borderAccent
  );
  const safeBtnPrimary = normalizeHexColor(getRawColor('btnPrimary'), COLOR_DEFAULTS.btnPrimary);
  const safeTextPrimary = normalizeHexColor(getRawColor('textPrimary'), COLOR_DEFAULTS.textPrimary);
  const safeTextModal = normalizeHexColor(getRawColor('textModal'), COLOR_DEFAULTS.textModal);

  const normalizedTheme: AssociationTheme = {
    bgPrimary: safeBgPrimary,
    bgModal: safeBgModal,
    borderAccent: safeBorderAccent,
    btnPrimary: safeBtnPrimary,
    textPrimary: safeTextPrimary,
    textModal: safeTextModal,
  };

  const bgContrast = getContrastRatio(safeBgPrimary, safeTextPrimary);
  const modalContrast = getContrastRatio(safeBgModal, safeTextModal);
  const btnTextColor = getReadableTextColor(safeBtnPrimary);
  const btnContrast = getContrastRatio(safeBtnPrimary, btnTextColor);

  const suggestedBgText = suggestReadableTextColor(safeBgPrimary).toUpperCase();
  const suggestedModalText = suggestReadableTextColor(safeBgModal).toUpperCase();

  function updateField(key: ThemeColorKey, value: string, nextPresetKey = 'custom') {
    onChange({
      presetKey: nextPresetKey,
      theme: {
        ...normalizedTheme,
        ...theme,
        [key]: value,
      },
    });
  }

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
            const pTextPrimary = preset.textPrimary ?? '#FFFFFF';
            const pTextModal = preset.textModal ?? '#FFFFFF';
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
                      textPrimary: pTextPrimary,
                      textModal: pTextModal,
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
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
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
                    <span className="mx-0.5 h-3.5 w-px bg-white/20" aria-hidden="true" />
                    <span
                      className="inline-flex h-4 items-center justify-center rounded border border-white/25 px-1.5 text-[10px] font-bold leading-none"
                      style={{ backgroundColor: preset.bgPrimary, color: pTextPrimary }}
                      title={`ฟ้อนต์หน้าเว็บ: ${pTextPrimary}`}
                    >
                      Aa
                    </span>
                    <span
                      className="inline-flex h-4 items-center justify-center rounded border border-white/25 px-1.5 text-[10px] font-bold leading-none"
                      style={{ backgroundColor: preset.bgModal, color: pTextModal }}
                      title={`ฟ้อนต์ใน Modal: ${pTextModal}`}
                    >
                      Aa
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 6 Custom Color Inputs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {COLOR_FIELDS.map(({ key, label, hint, placeholder, isTextColor }) => {
          const rawValue = getRawColor(key);
          const safeValue = normalizeHexColor(rawValue, COLOR_DEFAULTS[key]);
          const contrastPair =
            key === 'textPrimary'
              ? { ratio: bgContrast, suggested: suggestedBgText }
              : key === 'textModal'
              ? { ratio: modalContrast, suggested: suggestedModalText }
              : null;

          return (
            <div
              key={key}
              className="rounded-xl border border-white/15 bg-[#0B1528]/60 p-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <label className="block text-sm font-medium text-white">{label}</label>
                  <p className="mb-2 text-xs text-slate-300">{hint}</p>
                </div>
                {contrastPair && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      contrastPair.ratio >= 4.5
                        ? 'border border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                        : 'border border-amber-400/70 bg-amber-500/20 text-amber-100'
                    }`}
                  >
                    {contrastPair.ratio >= 4.5
                      ? `อ่านชัด (${contrastPair.ratio}:1)`
                      : `ตัดกันน้อย (${contrastPair.ratio}:1)`}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="color"
                  disabled={disabled}
                  value={safeValue.toLowerCase()}
                  onChange={(e) => updateField(key, e.target.value.toUpperCase())}
                  aria-label={label}
                  className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-white/20 bg-transparent p-0.5 disabled:cursor-not-allowed"
                />
                <input
                  type="text"
                  disabled={disabled}
                  maxLength={7}
                  value={rawValue}
                  onChange={(e) => {
                    const raw = e.target.value.trim().toUpperCase();
                    updateField(key, raw.startsWith('#') ? raw : `#${raw}`);
                  }}
                  onBlur={() => {
                    const normalized = normalizeHexColor(rawValue, COLOR_DEFAULTS[key]);
                    if (normalized !== rawValue) {
                      updateField(key, normalized, presetKey);
                    }
                  }}
                  placeholder={placeholder}
                  className="h-10 flex-1 rounded-lg border border-white/20 bg-[#0a1128] px-3 font-mono text-sm uppercase text-white focus:border-cyan-300 focus:outline-none disabled:opacity-60"
                />
              </div>

              {isTextColor && contrastPair && (
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {TEXT_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        disabled={disabled}
                        onClick={() => updateField(key, hex)}
                        title={hex}
                        className={`h-6 w-6 rounded-md border transition ${
                          safeValue === hex
                            ? 'border-[#98FB98] ring-2 ring-[#98FB98]/40'
                            : 'border-white/30 hover:border-cyan-300'
                        } disabled:cursor-not-allowed disabled:opacity-60`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                  {contrastPair.ratio < 4.5 && !disabled && (
                    <button
                      type="button"
                      onClick={() => updateField(key, contrastPair.suggested)}
                      className="rounded-lg border border-amber-300/70 bg-amber-500/20 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-500/30"
                    >
                      ปรับเป็น {contrastPair.suggested}
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Contrast Warnings */}
      {(bgContrast < 4.5 || modalContrast < 4.5) && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-400/60 bg-amber-500/10 p-3 text-xs text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
          <div className="flex-1 space-y-1.5">
            {bgContrast < 4.5 && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p>
                  สีฟ้อนต์หน้าเว็บ ({safeTextPrimary}) เทียบกับพื้นหลังหลัก ({safeBgPrimary}) คมชัด{' '}
                  {bgContrast}:1 (ต่ำกว่าเกณฑ์แนะนำ 4.5:1)
                </p>
                {!disabled && (
                  <button
                    type="button"
                    onClick={() => updateField('textPrimary', suggestedBgText)}
                    className="rounded border border-amber-300/70 bg-amber-500/20 px-2 py-0.5 text-[11px] font-semibold text-amber-100 hover:bg-amber-500/30"
                  >
                    แก้เป็น {suggestedBgText}
                  </button>
                )}
              </div>
            )}
            {modalContrast < 4.5 && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p>
                  สีฟ้อนต์ใน Modal ({safeTextModal}) เทียบกับพื้นหลัง Modal ({safeBgModal}) คมชัด{' '}
                  {modalContrast}:1 (ต่ำกว่าเกณฑ์แนะนำ 4.5:1)
                </p>
                {!disabled && (
                  <button
                    type="button"
                    onClick={() => updateField('textModal', suggestedModalText)}
                    className="rounded border border-amber-300/70 bg-amber-500/20 px-2 py-0.5 text-[11px] font-semibold text-amber-100 hover:bg-amber-500/30"
                  >
                    แก้เป็น {suggestedModalText}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Live Preview */}
      <div
        className="rounded-2xl border p-4"
        style={{
          backgroundColor: safeBgPrimary,
          color: safeTextPrimary,
          borderColor: `color-mix(in srgb, ${safeTextPrimary} 20%, transparent)`,
        }}
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-medium opacity-85">
            ตัวอย่างหน้าเว็บทั่วไป (สีฟ้อนต์: {safeTextPrimary})
          </span>
          <span className="opacity-80">Button Contrast: {btnContrast}:1</span>
        </div>

        <div
          className="rounded-xl border p-4 shadow-lg"
          style={{
            backgroundColor: safeBgModal,
            borderColor: safeBorderAccent,
            color: safeTextModal,
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <LogoAvatar
                src={logoUrl}
                alt={assocName || 'Logo'}
                mode={logoBgMode}
                sizeClass="h-12 w-12"
              />
              <div>
                <p className="text-sm font-semibold">
                  {assocName || 'ชื่อสมาคมตัวอย่าง'}
                </p>
                <span
                  className="mt-0.5 inline-block rounded-full border px-2 py-0.5 text-[11px] font-medium"
                  style={{ borderColor: safeBorderAccent, color: safeBorderAccent }}
                >
                  ปีบัญชี 2569 • ออนไลน์
                </span>
              </div>
            </div>

            <button
              type="button"
              className="rounded-lg px-4 py-2 text-sm font-semibold shadow transition"
              style={{ backgroundColor: safeBtnPrimary, color: btnTextColor }}
            >
              ตัวอย่างปุ่มหลัก
            </button>
          </div>

          <div
            className="mt-4 grid grid-cols-2 gap-3 border-t pt-3 text-xs sm:grid-cols-3"
            style={{ borderColor: `color-mix(in srgb, ${safeTextModal} 20%, transparent)` }}
          >
            <div>
              <span className="opacity-75">สมาชิกคงเหลือ</span>
              <p className="mt-0.5 text-base font-semibold">342 คน</p>
            </div>
            <div>
              <span className="opacity-75">เงินคงเหลือรวม</span>
              <p className="mt-0.5 text-base font-semibold">128,450.00</p>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <span className="opacity-75">สลิปรอตรวจสอบ</span>
              <p className="mt-0.5 text-base font-semibold" style={{ color: safeBorderAccent }}>
                4 รายการ
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}