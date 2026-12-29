// components/association/ThaiDatePicker.tsx
'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, Check, Search, X } from 'lucide-react';

const THAI_MONTHS = [
  { value: 1, label: 'มกราคม', short: 'ม.ค.' },
  { value: 2, label: 'กุมภาพันธ์', short: 'ก.พ.' },
  { value: 3, label: 'มีนาคม', short: 'มี.ค.' },
  { value: 4, label: 'เมษายน', short: 'เม.ย.' },
  { value: 5, label: 'พฤษภาคม', short: 'พ.ค.' },
  { value: 6, label: 'มิถุนายน', short: 'มิ.ย.' },
  { value: 7, label: 'กรกฎาคม', short: 'ก.ค.' },
  { value: 8, label: 'สิงหาคม', short: 'ส.ค.' },
  { value: 9, label: 'กันยายน', short: 'ก.ย.' },
  { value: 10, label: 'ตุลาคม', short: 'ต.ค.' },
  { value: 11, label: 'พฤศจิกายน', short: 'พ.ย.' },
  { value: 12, label: 'ธันวาคม', short: 'ธ.ค.' },
] as const;

interface ParsedDate {
  yearCE: number;
  month: number;
  day: number;
}

function getDaysInMonth(yearCE: number | null, month: number | null): number {
  if (!month) return 31;
  // หากยังไม่เลือกปี ให้รองรับ 29 วันสำหรับเดือน ก.พ. ชั่วคราว แล้วค่อยตัดอัตโนมัติเมื่อเลือกปี
  const y = yearCE ?? 2024;
  const dt = new Date(0);
  dt.setFullYear(y, month, 0);
  return dt.getDate();
}

function parseISO(iso?: string): ParsedDate | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1) return null;
  if (d > getDaysInMonth(y, m)) return null;
  return { yearCE: y, month: m, day: d };
}

function formatISO(y: number, m: number, d: number): string {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** กันกรณีส่ง CSS var หรือสีพื้นหลังสว่างเข้ามา ทำให้ตัวอักษรขาวใน <option> อ่านยาก */
function resolveSafeOptionBg(raw?: string): string {
  const fallback = '#0a1128';
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (/var\s*\(/i.test(trimmed)) return fallback;

  const m3 = /^#([0-9a-f]{3})$/i.exec(trimmed);
  const m6 = /^#([0-9a-f]{6})$/i.exec(trimmed);
  let r: number;
  let g: number;
  let b: number;

  if (m3) {
    r = parseInt(m3[1][0] + m3[1][0], 16);
    g = parseInt(m3[1][1] + m3[1][1], 16);
    b = parseInt(m3[1][2] + m3[1][2], 16);
  } else if (m6) {
    r = parseInt(m6[1].slice(0, 2), 16);
    g = parseInt(m6[1].slice(2, 4), 16);
    b = parseInt(m6[1].slice(4, 6), 16);
  } else {
    return fallback;
  }

  const toLinear = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  const luminance =
    0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  // เกณฑ์ ~0.18 เพื่อให้คอนทราสต์กับตัวอักษร #ffffff >= 4.5:1
  return luminance > 0.18 ? fallback : trimmed;
}

interface ThaiDatePickerProps {
  value: string;
  onChange: (isoDate: string) => void;
  maxDateISO?: string;
  minYearCE?: number;
  maxYearCE?: number;
  /** จำนวนปีในอนาคตที่เปิดให้เลือก (ค่าเริ่มต้น 0; ใช้เฉพาะเมื่อไม่กำหนด maxYearCE/maxDateISO) */
  futureYears?: number;
  required?: boolean;
  /** แสดงคอลัมน์อายุโดยประมาณและปุ่มกรองช่วง พ.ศ. สำหรับวันเกิด */
  showAgeInPopup?: boolean;
  /** สีพื้นหลังของตัวเลือกใน dropdown (หากส่งสีสว่างหรือ var(...) จะ fallback เป็น #0a1128) */
  optionBg?: string;
  /** สีเน้นปุ่มหลักจากธีมสมาคม */
  accentColor?: string;
  /** จัดปุ่ม Popup แยกบรรทัดสำหรับคอลัมน์แคบ */
  compact?: boolean;
}

const SELECT_CLS = [
  'h-10 rounded-lg border border-white/20 px-2.5 text-sm text-white',
  'bg-[#0a1128] [color-scheme:dark]',
  'focus:border-[var(--assoc-border,#98FB98)] focus:outline-none',
].join(' ');

export function ThaiDatePicker({
  value,
  onChange,
  maxDateISO,
  minYearCE,
  maxYearCE,
  futureYears = 0,
  required = false,
  showAgeInPopup = false,
  optionBg = '#0a1128',
  accentColor,
  compact = false,
}: ThaiDatePickerProps) {
  const maxDate = useMemo(() => parseISO(maxDateISO), [maxDateISO]);
  const baseYearCE = maxDate?.yearCE ?? new Date().getFullYear();
  const safeFutureYears = Number.isFinite(futureYears)
    ? Math.max(0, Math.floor(futureYears))
    : 0;

  const anchorYearCE = maxYearCE ?? maxDate?.yearCE ?? baseYearCE;
  const effectiveMaxYear =
    maxYearCE ?? maxDate?.yearCE ?? baseYearCE + safeFutureYears;
  const effectiveMinYear = Math.min(
    minYearCE ?? (showAgeInPopup ? anchorYearCE - 105 : anchorYearCE - 20),
    effectiveMaxYear
  );

  const initial = parseISO(value);
  const [day, setDay] = useState<number | null>(initial?.day ?? null);
  const [month, setMonth] = useState<number | null>(initial?.month ?? null);
  const [yearCE, setYearCE] = useState<number | null>(initial?.yearCE ?? null);

  const [popupOpen, setPopupOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [bandKey, setBandKey] = useState<string>('ALL');

  const lastEmittedRef = useRef<string>(value);

  // ซิงก์เมื่อ parent เปลี่ยนค่า value จากภายนอกเท่านั้น (ไม่ล้างค่าที่ผู้ใช้กำลังเลือกค้างไว้)
  useEffect(() => {
    if (value === lastEmittedRef.current) return;
    lastEmittedRef.current = value;
    const p = parseISO(value);
    if (p) {
      setYearCE(p.yearCE);
      setMonth(p.month);
      setDay(p.day);
    } else {
      setYearCE(null);
      setMonth(null);
      setDay(null);
    }
  }, [value]);

  // ล็อกการเลื่อนหน้าหลัง และรองรับปุ่ม Esc เพื่อปิด Popup
  useEffect(() => {
    if (!popupOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPopupOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [popupOpen]);

  function clampAndEmit(nextY: number | null, nextM: number | null, nextD: number | null) {
    let clampedM = nextM;
    let clampedD = nextD;

    if (nextY && maxDate && nextY === maxDate.yearCE) {
      if (clampedM && clampedM > maxDate.month) clampedM = maxDate.month;
      if (clampedM === maxDate.month && clampedD && clampedD > maxDate.day) {
        clampedD = maxDate.day;
      }
    }

    if (clampedM) {
      const dim = getDaysInMonth(nextY, clampedM);
      if (clampedD && clampedD > dim) clampedD = dim;
    }

    setYearCE(nextY);
    setMonth(clampedM);
    setDay(clampedD);

    if (nextY && clampedM && clampedD) {
      const iso = formatISO(nextY, clampedM, clampedD);
      lastEmittedRef.current = iso;
      onChange(iso);
    } else {
      lastEmittedRef.current = '';
      if (value !== '') onChange('');
    }
  }

  const maxAllowedMonth =
    yearCE && maxDate && yearCE === maxDate.yearCE ? maxDate.month : 12;

  const daysLimit = (() => {
    const dim = getDaysInMonth(yearCE, month);
    if (yearCE && month && maxDate && yearCE === maxDate.yearCE && month === maxDate.month) {
      return Math.min(dim, maxDate.day);
    }
    return dim;
  })();

  const yearOptions = useMemo(() => {
    const list: Array<{ ce: number; be: number; approxAge: number }> = [];
    for (let y = effectiveMaxYear; y >= effectiveMinYear; y -= 1) {
      list.push({
        ce: y,
        be: y + 543,
        approxAge: baseYearCE - y,
      });
    }
    return list;
  }, [effectiveMaxYear, effectiveMinYear, baseYearCE]);

  const decadeBands = useMemo(() => {
    if (!showAgeInPopup) return [];
    const maxBE = effectiveMaxYear + 543;
    const minBE = effectiveMinYear + 543;
    return [
      { key: 'ALL', label: 'ทั้งหมด', minBE, maxBE },
      { key: '2540+', label: `2540–${Math.max(2540, maxBE)}`, minBE: 2540, maxBE },
      { key: '2520', label: '2520–2539', minBE: 2520, maxBE: 2539 },
      { key: '2510', label: '2510–2519', minBE: 2510, maxBE: 2519 },
      { key: '2500', label: '2500–2509', minBE: 2500, maxBE: 2509 },
      { key: '2490', label: '2490–2499', minBE: 2490, maxBE: 2499 },
      { key: 'OLD', label: '≤ 2489', minBE, maxBE: 2489 },
    ].filter((b) => b.key === 'ALL' || (b.maxBE >= minBE && b.minBE <= maxBE));
  }, [showAgeInPopup, effectiveMaxYear, effectiveMinYear]);

  const filteredYears = useMemo(() => {
    const q = search.trim();
    const activeBand = decadeBands.find((b) => b.key === bandKey);
    return yearOptions.filter((item) => {
      if (activeBand && (item.be < activeBand.minBE || item.be > activeBand.maxBE)) {
        return false;
      }
      if (!q) return true;
      return (
        String(item.be).includes(q) ||
        String(item.ce).includes(q) ||
        (showAgeInPopup && item.approxAge >= 0 && String(item.approxAge) === q)
      );
    });
  }, [yearOptions, decadeBands, bandKey, search, showAgeInPopup]);

  const safeOptionBg = resolveSafeOptionBg(optionBg);
  const optStyle = { backgroundColor: safeOptionBg, color: '#ffffff' };

  return (
    <div className="space-y-1.5">
      <div className={compact ? 'grid grid-cols-12 gap-1.5' : 'flex flex-wrap items-center gap-1.5 sm:flex-nowrap'}>
        {/* วัน */}
        <select
          aria-label="วัน"
          required={required}
          value={day ?? ''}
          onChange={(e) => clampAndEmit(yearCE, month, e.target.value ? Number(e.target.value) : null)}
          className={`${SELECT_CLS} ${compact ? 'col-span-3' : 'w-[72px] shrink-0'}`}
        >
          <option value="" style={optStyle}>วัน</option>
          {Array.from({ length: daysLimit }, (_, i) => i + 1).map((d) => (
            <option key={d} value={d} style={optStyle}>
              {d}
            </option>
          ))}
        </select>

        {/* เดือนไทย */}
        <select
          aria-label="เดือน"
          required={required}
          value={month ?? ''}
          onChange={(e) => clampAndEmit(yearCE, e.target.value ? Number(e.target.value) : null, day)}
          className={`${SELECT_CLS} ${compact ? 'col-span-4' : 'min-w-[106px] flex-1'}`}
        >
          <option value="" style={optStyle}>เดือน</option>
          {THAI_MONTHS.filter((m) => m.value <= maxAllowedMonth).map((m) => (
            <option key={m.value} value={m.value} style={optStyle}>
              {compact ? m.short : m.label}
            </option>
          ))}
        </select>

        {/* ปี พ.ศ. (แสดง ค.ศ. ควบคู่กัน) */}
        <select
          aria-label="ปี พ.ศ."
          required={required}
          value={yearCE ?? ''}
          onChange={(e) => clampAndEmit(e.target.value ? Number(e.target.value) : null, month, day)}
          className={`${SELECT_CLS} ${compact ? 'col-span-5' : 'min-w-[138px] flex-1 font-medium'}`}
        >
          <option value="" style={optStyle}>ปี พ.ศ. (ค.ศ.)</option>
          {yearOptions.map((item) => (
            <option key={item.ce} value={item.ce} style={optStyle}>
              {item.be} ({item.ce})
            </option>
          ))}
        </select>

        {/* ปุ่มเปิด Popup เทียบปี */}
        <button
          type="button"
          onClick={() => {
            setSearch('');
            setBandKey('ALL');
            setPopupOpen(true);
          }}
          className={[
            'inline-flex shrink-0 items-center justify-center gap-1 rounded-lg border',
            'border-white/25 bg-[#0a1128] px-2.5 text-xs font-medium text-white',
            'transition hover:border-[var(--assoc-border,#98FB98)]',
            compact ? 'col-span-12 h-8' : 'h-10',
          ].join(' ')}
          title="เปิดตารางเทียบปี พ.ศ. = ค.ศ."
        >
          <Calendar className="h-3.5 w-3.5" style={{ color: accentColor }} />
          <span>เทียบปี</span>
        </button>
      </div>

      {/* แถบยืนยันวันที่ที่เลือก (พ.ศ. + ค.ศ.) */}
      {yearCE && month && day && (
        <p className="text-[11px] text-slate-200">
          เลือกแล้ว:{' '}
          <span className="font-semibold text-white">
            {day} {THAI_MONTHS[month - 1].label} {yearCE + 543}
          </span>{' '}
          <span className="text-slate-200/85">(ค.ศ. {yearCE})</span>
        </p>
      )}

      {/* Popup ตารางเลื่อนเทียบปี พ.ศ. = ค.ศ. */}
      {popupOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ตารางเทียบปี พ.ศ. และ ค.ศ."
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setPopupOpen(false)}
        >
          <div
            className="flex max-h-[82vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-[var(--assoc-border,#98FB98)]/60 bg-[var(--assoc-modal,#002B49)] text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/15 px-4 py-3">
              <div>
                <h3 className="text-sm font-bold text-white">เทียบปี พ.ศ. = ค.ศ.</h3>
                <p className="text-[11px] text-slate-200">
                  พิมพ์หรือเลื่อนตรวจแล้วกดแถวปีที่ต้องการเพื่อเลือกทันที
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPopupOpen(false)}
                aria-label="ปิดหน้าต่าง"
                className="rounded-lg border border-white/20 p-1.5 text-slate-200 hover:border-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Search & Quick Decade Filters */}
            <div className="space-y-2.5 border-b border-white/10 px-4 py-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="search"
                  inputMode="numeric"
                  autoFocus
                  value={search}
                  onChange={(e) => setSearch(e.target.value.replace(/\D/g, ''))}
                  placeholder={
                    showAgeInPopup
                      ? 'พิมพ์ พ.ศ., ค.ศ. หรืออายุ (เช่น 2500, 1957, 69)'
                      : 'พิมพ์ปี พ.ศ. หรือ ค.ศ. (เช่น 2570, 2027)'
                  }
                  className="h-9 w-full rounded-lg border border-white/20 bg-[#0a1128] pl-9 pr-3 text-xs text-white placeholder:text-slate-400 focus:border-[var(--assoc-border,#98FB98)] focus:outline-none"
                />
              </div>

              {decadeBands.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {decadeBands.map((band) => {
                    const active = bandKey === band.key;
                    return (
                      <button
                        key={band.key}
                        type="button"
                        onClick={() => setBandKey(band.key)}
                        className={[
                          'rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition',
                          active
                            ? 'border-[var(--assoc-border,#98FB98)] bg-white/15 text-white'
                            : 'border-white/20 bg-black/20 text-slate-200 hover:text-white',
                        ].join(' ')}
                      >
                        {band.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Scrollable Year Table */}
            <div className="flex-1 overflow-y-auto px-4 py-2">
              {filteredYears.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-200">
                  ไม่พบปีที่ตรงกับ &ldquo;{search}&rdquo;
                </p>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-[var(--assoc-modal,#002B49)] text-[11px] text-slate-200">
                    <tr className="border-b border-white/15">
                      <th className="py-2 font-semibold">พ.ศ.</th>
                      <th className="py-2 font-semibold">ค.ศ.</th>
                      {showAgeInPopup && (
                        <th className="py-2 text-right font-semibold">อายุโดยประมาณ</th>
                      )}
                      <th className="w-10 py-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {filteredYears.map((item) => {
                      const isSelected = yearCE === item.ce;
                      return (
                        <tr
                          key={item.ce}
                          onClick={() => {
                            clampAndEmit(item.ce, month, day);
                            setPopupOpen(false);
                          }}
                          className={[
                            'cursor-pointer transition',
                            isSelected ? 'bg-white/15 font-semibold' : 'hover:bg-white/10',
                          ].join(' ')}
                        >
                          <td className="py-2 font-mono text-sm text-white">
                            พ.ศ. {item.be}
                          </td>
                          <td className="py-2 font-mono text-slate-200">
                            ค.ศ. {item.ce}
                          </td>
                          {showAgeInPopup && (
                            <td className="py-2 text-right text-slate-200">
                              {item.approxAge >= 0 ? `~${item.approxAge} ปี` : '-'}
                            </td>
                          )}
                          <td className="py-2 text-right">
                            {isSelected && (
                              <Check
                                className="ml-auto h-4 w-4"
                                style={{ color: accentColor }}
                              />
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between border-t border-white/10 px-4 py-2.5 text-[11px] text-slate-200">
              <span>สูตรแปลง: ค.ศ. + 543 = พ.ศ.</span>
              <button
                type="button"
                onClick={() => setPopupOpen(false)}
                className="rounded-lg border border-white/25 px-3 py-1 text-xs font-medium text-white hover:border-white"
              >
                ปิด
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}