// components/association/A4PrintShell.tsx
'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Printer } from 'lucide-react';
import type { DigitMode } from '@/lib/association/member-welfare-utils';

interface A4PrintShellProps {
  title: string;
  backHref: string;
  backLabel: string;
  digitMode: DigitMode;
  yearOptions?: number[];
  selectedYear?: number;
  children: ReactNode;
}

export function A4PrintShell({
  title,
  backHref,
  backLabel,
  digitMode,
  yearOptions,
  selectedYear,
  children,
}: A4PrintShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function updateQuery(next: Record<string, string>) {
    const sp = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(next)) {
      sp.set(k, v);
    }
    router.replace(`${pathname}?${sp.toString()}`);
  }

  const fontStack =
    digitMode === 'THAI'
      ? "'TH Sarabun IT๙', 'TH SarabunPSK', 'TH Sarabun New', 'Sarabun', sans-serif"
      : "'TH SarabunPSK', 'TH Sarabun New', 'Sarabun', sans-serif";

  return (
    <div className="min-h-screen bg-slate-200 pb-10 text-black print:bg-white print:pb-0">
      <style jsx global>{`
        @import url('https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700&display=swap');
        @page {
          size: A4 portrait;
          margin: 12mm 14mm;
        }
        @media print {
          html,
          body {
            background: #ffffff !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .a4-sheet {
            width: 100% !important;
            min-height: auto !important;
            margin: 0 !important;
            padding: 0 !important;
            box-shadow: none !important;
            border: none !important;
          }
        }
      `}</style>

      {/* Control Toolbar (ซ่อนอัตโนมัติเวลาสั่งพิมพ์) */}
      <div className="sticky top-0 z-20 border-b border-slate-700 bg-[#0a1128] px-4 py-3 text-white shadow print:hidden">
        <div className="mx-auto flex max-w-[210mm] flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href={backHref}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3 py-1.5 text-xs text-white hover:border-[#98FB98]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {backLabel}
            </Link>
            <span className="hidden text-xs text-slate-300 sm:inline">{title}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {yearOptions && yearOptions.length > 0 && selectedYear && (
              <select
                value={selectedYear}
                onChange={(e) => updateQuery({ year: e.target.value })}
                className="h-9 rounded-lg border border-white/25 bg-[#002B49] px-2.5 text-xs text-white"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    ปี พ.ศ. {y}
                  </option>
                ))}
              </select>
            )}

            <div className="flex overflow-hidden rounded-lg border border-white/25 text-xs">
              <button
                type="button"
                onClick={() => updateQuery({ digits: 'ARABIC' })}
                className={`px-3 py-1.5 ${
                  digitMode === 'ARABIC'
                    ? 'bg-[#008080] font-semibold text-white'
                    : 'bg-[#002B49] text-slate-300'
                }`}
              >
                อารบิก (123)
              </button>
              <button
                type="button"
                onClick={() => updateQuery({ digits: 'THAI' })}
                className={`px-3 py-1.5 ${
                  digitMode === 'THAI'
                    ? 'bg-[#008080] font-semibold text-white'
                    : 'bg-[#002B49] text-slate-300'
                }`}
              >
                เลขไทย (IT๙)
              </button>
            </div>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#008080] px-4 py-1.5 text-xs font-semibold text-white shadow hover:brightness-110"
            >
              <Printer className="h-4 w-4" />
              พิมพ์ A4 / บันทึก PDF
            </button>
          </div>
        </div>
      </div>

      {/* A4 Paper Surface */}
      <article
        className="a4-sheet mx-auto my-6 w-[210mm] min-h-[297mm] border border-slate-300 bg-white px-[14mm] py-[12mm] text-black shadow-lg"
        style={{ fontFamily: fontStack, fontSize: '15pt', lineHeight: 1.35 }}
      >
        {children}
      </article>
    </div>
  );
}