// lib/association/theme-utils.ts
import type { CSSProperties } from 'react';

export interface AssociationTheme {
  bgPrimary: string;    // 1. สีพื้นหลังหลัก      (default: #0a1128)
  bgModal: string;      // 2. สีพื้นหลัง Modal   (default: #002B49)
  borderAccent: string; // 3. สีเส้น / ขอบเน้น  (default: #98FB98)
  btnPrimary: string;   // 4. สีปุ่มหลัก         (default: #008080)
}

function getRelativeLuminance(hex: string): number {
  const c = hex.replace('#', '');
  const rgb = [0, 2, 4].map((i) => {
    const v = parseInt(c.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

export function getReadableTextColor(bgHex: string): string {
  return getRelativeLuminance(bgHex) > 0.42 ? '#0a1128' : '#FFFFFF';
}

export function buildThemeCssVars(theme: AssociationTheme): CSSProperties {
  return {
    '--assoc-bg': theme.bgPrimary,
    '--assoc-modal': theme.bgModal,
    '--assoc-border': theme.borderAccent,
    '--assoc-btn': theme.btnPrimary,
    '--assoc-btn-text': getReadableTextColor(theme.btnPrimary),
    '--assoc-surface': `color-mix(in srgb, ${theme.bgModal} 65%, ${theme.bgPrimary})`,
    '--assoc-border-subtle': `color-mix(in srgb, ${theme.borderAccent} 35%, transparent)`,
    '--assoc-btn-hover': `color-mix(in srgb, ${theme.btnPrimary} 85%, #ffffff)`,
  } as CSSProperties;
}