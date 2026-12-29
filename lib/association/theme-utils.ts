// lib/association/theme-utils.ts
import type { CSSProperties } from 'react';

export interface AssociationTheme {
  bgPrimary: string;    // 1. สีพื้นหลังหลัก        (default: #0a1128)
  bgModal: string;      // 2. สีพื้นหลัง Modal     (default: #002B49)
  borderAccent: string; // 3. สีเส้น / ขอบเน้น    (default: #98FB98)
  btnPrimary: string;   // 4. สีปุ่มหลัก           (default: #008080)
  textPrimary?: string; // 5. สีฟ้อนต์หน้าเว็บทั่วไป (default: #FFFFFF)
  textModal?: string;   // 6. สีฟ้อนต์ใน Modal/Card (default: #FFFFFF)
}

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

export function normalizeHexColor(input: string, fallback = '#FFFFFF'): string {
  const clean = input.trim().toUpperCase();
  if (HEX_COLOR_RE.test(clean)) return clean;
  if (/^[0-9A-Fa-f]{6}$/.test(clean)) return `#${clean}`;
  return fallback;
}

function getRelativeLuminance(hex: string): number {
  const safe = normalizeHexColor(hex, '#0A1128').slice(1);
  const rgb = [0, 2, 4].map((i) => {
    const v = parseInt(safe.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

export function suggestReadableTextColor(bgHex: string): '#FFFFFF' | '#0a1128' {
  const bgL = getRelativeLuminance(bgHex);
  const whiteL = 1;
  const darkL = getRelativeLuminance('#0a1128');
  const ratioWhite = (Math.max(whiteL, bgL) + 0.05) / (Math.min(whiteL, bgL) + 0.05);
  const ratioDark = (Math.max(darkL, bgL) + 0.05) / (Math.min(darkL, bgL) + 0.05);
  return ratioWhite >= ratioDark ? '#FFFFFF' : '#0a1128';
}

export function getReadableTextColor(bgHex: string): string {
  return suggestReadableTextColor(bgHex);
}

export function buildThemeCssVars(theme: AssociationTheme): CSSProperties {
  const bgPrimary = normalizeHexColor(theme.bgPrimary, '#0A1128');
  const bgModal = normalizeHexColor(theme.bgModal, '#002B49');
  const borderAccent = normalizeHexColor(theme.borderAccent, '#98FB98');
  const btnPrimary = normalizeHexColor(theme.btnPrimary, '#008080');
  const textPrimary = normalizeHexColor(theme.textPrimary ?? '#FFFFFF', '#FFFFFF');
  const textModal = normalizeHexColor(theme.textModal ?? '#FFFFFF', '#FFFFFF');

  return {
    '--assoc-bg': bgPrimary,
    '--assoc-modal': bgModal,
    '--assoc-border': borderAccent,
    '--assoc-btn': btnPrimary,
    '--assoc-btn-text': getReadableTextColor(btnPrimary),
    '--assoc-text': textPrimary,
    '--assoc-text-muted': `color-mix(in srgb, ${textPrimary} 72%, transparent)`,
    '--assoc-modal-text': textModal,
    '--assoc-modal-text-muted': `color-mix(in srgb, ${textModal} 75%, transparent)`,
    '--assoc-surface': `color-mix(in srgb, ${bgModal} 65%, ${bgPrimary})`,
    '--assoc-border-subtle': `color-mix(in srgb, ${borderAccent} 35%, transparent)`,
    '--assoc-btn-hover': `color-mix(in srgb, ${btnPrimary} 85%, #ffffff)`,
  } as CSSProperties;
}