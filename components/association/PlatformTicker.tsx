// components/association/PlatformTicker.tsx
'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ExternalLink, Megaphone, Pause, Play, X } from 'lucide-react';

export interface PlatformAnnouncementItem {
  id: string;
  tag?: string | null;
  message: string;
  linkUrl?: string | null;
  linkLabel?: string | null;
}

interface PlatformTickerProps {
  items: PlatformAnnouncementItem[];
  speedSeconds?: number;
}

export function PlatformTicker({
  items,
  speedSeconds = 42,
}: PlatformTickerProps) {
  const [paused, setPaused] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  if (dismissed || items.length === 0) return null;

  return (
    <div
      role="region"
      aria-label="ข่าวประชาสัมพันธ์จากผู้ดูแลระบบแพลตฟอร์ม"
      className="relative z-20 border-b border-cyan-400/35 bg-[#030b1c]/95 backdrop-blur-md"
    >
      <style>{`
        @keyframes niivaaAssocMarquee {
          0% { transform: translateX(0%); }
          100% { transform: translateX(-50%); }
        }
        .niivaa-ticker-viewport:hover .niivaa-ticker-track {
          animation-play-state: paused !important;
        }
        @media (prefers-reduced-motion: reduce) {
          .niivaa-ticker-track {
            animation: none !important;
          }
        }
      `}</style>

      <div className="mx-auto flex max-w-7xl items-center gap-3 px-3 py-2 sm:px-4">
        {/* Left Label Badge */}
        <div
          className={[
            'inline-flex shrink-0 items-center gap-1.5 rounded-full border',
            'border-[#98FB98]/55 bg-[#008080]/25 px-2.5 py-1',
            'text-[10px] font-bold tracking-wide text-[#98FB98]',
            'shadow-[0_0_12px_rgba(152,251,152,0.18)] sm:text-[11px]',
          ].join(' ')}
        >
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#98FB98]" />
          <Megaphone className="h-3 w-3" />
          <span className="hidden sm:inline">ประกาศจากแพลตฟอร์ม</span>
          <span className="sm:hidden">ประกาศ</span>
        </div>

        {/* Scrolling Viewport */}
        <div className="niivaa-ticker-viewport relative flex-1 overflow-hidden">
          <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-6 bg-gradient-to-r from-[#030b1c] to-transparent" />
          <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-6 bg-gradient-to-l from-[#030b1c] to-transparent" />

          <div
            className="niivaa-ticker-track flex w-max items-center"
            style={{
              animation: `niivaaAssocMarquee ${speedSeconds}s linear infinite`,
              animationPlayState: paused ? 'paused' : 'running',
            }}
          >
            {[0, 1].map((dupIdx) => (
              <div
                key={dupIdx}
                aria-hidden={dupIdx === 1}
                className="flex shrink-0 items-center gap-8 pr-8"
              >
                {items.map((item) => (
                  <div
                    key={`${dupIdx}-${item.id}`}
                    className="inline-flex items-center gap-2 text-xs text-slate-200"
                  >
                    {item.tag && (
                      <span className="rounded border border-cyan-400/45 bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-bold text-cyan-200">
                        {item.tag}
                      </span>
                    )}
                    <span className="whitespace-nowrap">{item.message}</span>
                    {item.linkUrl && (
                      <Link
                        href={item.linkUrl}
                        tabIndex={dupIdx === 1 ? -1 : undefined}
                        className={[
                          'inline-flex items-center gap-1 whitespace-nowrap font-semibold',
                          'text-[#98FB98] underline decoration-[#98FB98]/40 underline-offset-2',
                          'hover:text-white',
                        ].join(' ')}
                      >
                        {item.linkLabel || 'ดูรายละเอียด'}
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                    )}
                    <span className="ml-2 text-cyan-500/60" aria-hidden="true">
                      •
                    </span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? 'เล่นข้อความวิ่ง' : 'หยุดข้อความวิ่งชั่วคราว'}
            title={paused ? 'เล่นต่อ' : 'หยุดชั่วคราว'}
            className="rounded-lg border border-white/15 p-1 text-slate-300 transition hover:border-cyan-400/60 hover:text-cyan-200"
          >
            {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="ซ่อนแถบประกาศ"
            title="ซ่อนชั่วคราว"
            className="rounded-lg border border-white/15 p-1 text-slate-400 transition hover:border-white/40 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Subtle Neon Hairline */}
      <div className="h-px w-full bg-gradient-to-r from-transparent via-cyan-400/60 to-transparent" />
    </div>
  );
}