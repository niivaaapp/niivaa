// src/components/association/LogoAvatar.tsx
'use client';

import { Building2 } from 'lucide-react';
import type { LogoBgMode } from '@/lib/association/theme-presets';

interface LogoAvatarProps {
  src?: string | null;
  alt: string;
  mode: LogoBgMode;
  sizeClass?: string;
}

export function LogoAvatar({ src, alt, mode, sizeClass = 'h-14 w-14' }: LogoAvatarProps) {
  const frameClass =
    mode === 'WHITE_CIRCLE'
      ? 'rounded-full bg-white p-1.5 shadow-sm ring-1 ring-white/20'
      : mode === 'WHITE_ROUNDED'
      ? 'rounded-xl bg-white p-1.5 shadow-sm ring-1 ring-white/20'
      : 'rounded-xl bg-transparent';

  return (
    <div className={`flex shrink-0 items-center justify-center overflow-hidden ${sizeClass} ${frameClass}`}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} className="h-full w-full object-contain" />
      ) : (
        <Building2
          className={
            mode === 'TRANSPARENT' ? 'h-7 w-7 text-[var(--assoc-border)]' : 'h-7 w-7 text-[#0a1128]'
          }
        />
      )}
    </div>
  );
}