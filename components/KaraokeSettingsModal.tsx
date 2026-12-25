'use client';

import React, { useState } from 'react';
import {
  X,
  Palette,
  Megaphone,
  Sparkles,
  Sun,
  Moon,
  Check,
  RotateCcw,
  Search,
} from 'lucide-react';
import {
  KARAOKE_THEMES,
  QUEUE_FONT_COLOR_OPTIONS,
  type QueueFontColorId,
} from '@/lib/karaokeThemes';

export type SearchDisplayMode =
  | 'right-overlay'
  | 'bottom-strip'
  | 'below-search'
  | 'floating';

export interface BoardThemeConfig {
  bg: string;
  border: string;
  text: string;
  glow: number;
  pulse: number;
}

interface KaraokeSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  // ข้อความวิ่ง
  showAnnouncement: boolean;
  setShowAnnouncement: (v: boolean) => void;
  isLooping: boolean;
  setIsLooping: (v: boolean) => void;
  // ธีมกล่องคิว & สีฟ้อนต์
  queueThemeId: string;
  onSelectQueueTheme: (themeId: string) => void;
  queueFontColorId?: QueueFontColorId;
  onSelectQueueFontColor?: (colorId: QueueFontColorId) => void;
  // สัดส่วนความกว้างคิวฝั่งขวา
  asideWidthPercent?: number;
  onChangeAsideWidth?: (pct: number) => void;
  // รูปแบบการแสดงผลกล่องค้นหาบนจอคอมพิวเตอร์
  searchDisplayMode?: SearchDisplayMode;
  onChangeSearchDisplayMode?: (mode: SearchDisplayMode) => void;
  // สีขอบพรีเมียมเดิม
  boardTheme: BoardThemeConfig;
  setBoardTheme: (theme: BoardThemeConfig) => void;
  onSaveBoardTheme: () => Promise<void>;
  onResetBoardTheme: () => Promise<void>;
}

const SEARCH_MODE_OPTIONS: {
  id: SearchDisplayMode;
  title: string;
  desc: string;
  badge?: string;
}[] = [
  {
    id: 'right-overlay',
    title: '1. ทับคอลัมน์คิวฝั่งขวา',
    desc: 'แสดงแทนช่องคิวเพลงชั่วคราว ไม่บังวิดีโอเลย',
    badge: 'ค่าเริ่มต้น',
  },
  {
    id: 'bottom-strip',
    title: '2. แถบแนวนอนใต้ช่องค้นหา',
    desc: 'เห็นพร้อมกันทั้งวิดีโอ ผลค้นหา และคิวฝั่งขวา',
    badge: 'แนะนำ',
  },
  {
    id: 'below-search',
    title: '3. รายการ 2 แถวใต้ช่องค้นหา',
    desc: 'ย่อจอวิดีโอหลบขึ้นด้านบนอัตโนมัติ ไม่ทับภาพ',
  },
  {
    id: 'floating',
    title: '4. หน้าต่างลอยอิสระ',
    desc: 'ใช้ Popup เดิม ลากย้ายและย่อขยายเองได้',
  },
];

export default function KaraokeSettingsModal({
  isOpen,
  onClose,
  showAnnouncement,
  setShowAnnouncement,
  isLooping,
  setIsLooping,
  queueThemeId,
  onSelectQueueTheme,
  queueFontColorId,
  onSelectQueueFontColor,
  asideWidthPercent,
  onChangeAsideWidth,
  searchDisplayMode,
  onChangeSearchDisplayMode,
  boardTheme,
  setBoardTheme,
  onSaveBoardTheme,
  onResetBoardTheme,
}: KaraokeSettingsModalProps) {
  const [activeTab, setActiveTab] = useState<'theme' | 'marquee' | 'border'>('theme');

  if (!isOpen) return null;

  const darkThemes = KARAOKE_THEMES.filter((t) => t.mode === 'dark');
  const lightThemes = KARAOKE_THEMES.filter((t) => t.mode === 'light');

  return (
    <div
      className="fixed inset-0 z-[10005] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-[#071124] border border-cyan-500/35 rounded-3xl w-full max-w-xl shadow-[0_0_40px_rgba(34,211,238,0.2)] overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 bg-[#0a1730]">
          <div className="flex items-center gap-2">
            <Sparkles size={18} className="text-cyan-400" />
            <h3 className="text-white font-black text-sm tracking-wide">
              ตั้งค่าหน้าจอ &amp; ข้อความวิ่ง
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
            title="ปิดหน้าต่าง"
          >
            <X size={18} />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-3 gap-1.5 p-2.5 bg-[#050d1c] border-b border-white/10">
          <button
            type="button"
            onClick={() => setActiveTab('theme')}
            className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'theme'
                ? 'bg-cyan-500 text-slate-950 shadow-md'
                : 'text-slate-300 hover:bg-white/5'
            }`}
          >
            <Palette size={14} />
            <span>ธีม &amp; จัดวางจอ</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('marquee')}
            className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'marquee'
                ? 'bg-emerald-500 text-slate-950 shadow-md'
                : 'text-slate-300 hover:bg-white/5'
            }`}
          >
            <Megaphone size={14} />
            <span>ข้อความวิ่ง</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('border')}
            className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'border'
                ? 'bg-amber-400 text-slate-950 shadow-md'
                : 'text-slate-300 hover:bg-white/5'
            }`}
          >
            <Sparkles size={14} />
            <span>สีขอบจอ</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-5 max-h-[75vh] overflow-y-auto custom-scrollbar">
          {/* TAB 1: ธีมสี (8 เข้ม + 8 สว่าง) + สีฟ้อนต์ + สัดส่วนจอ + โหมดค้นหา */}
          {activeTab === 'theme' && (
            <div className="space-y-5">
              {/* กลุ่มโหมดเข้ม 8 สไตล์ */}
              <div>
                <div className="flex items-center gap-1.5 text-xs font-bold text-cyan-300 mb-2.5">
                  <Moon size={14} />
                  <span>โหมดพื้นเข้ม — ฟ้อนต์สีสว่าง (8 สไตล์)</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {darkThemes.map((preset) => {
                    const isSelected = queueThemeId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onSelectQueueTheme(preset.id)}
                        className={`relative p-2 rounded-2xl border-2 text-left transition-all ${
                          isSelected
                            ? 'border-cyan-400 ring-2 ring-cyan-400/30 scale-[1.02]'
                            : 'border-white/15 hover:border-white/40'
                        }`}
                        style={{ backgroundColor: preset.swatchBg }}
                      >
                        <div
                          className="h-7 rounded-lg mb-1.5 flex items-center justify-between px-2 border border-white/10"
                          style={{ backgroundColor: preset.swatchCard }}
                        >
                          <span
                            className="text-[11px] font-black leading-none"
                            style={{ color: preset.swatchText }}
                          >
                            Aa
                          </span>
                          <span
                            className="h-1.5 flex-1 mx-1.5 rounded-full opacity-85"
                            style={{ backgroundColor: preset.swatchText }}
                          />
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: preset.swatchAccent }}
                          />
                        </div>
                        <p
                          className="text-[11px] font-bold truncate"
                          style={{ color: preset.swatchText }}
                        >
                          {preset.name}
                        </p>
                        {isSelected && (
                          <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-cyan-400 text-slate-950 flex items-center justify-center shadow">
                            <Check size={12} strokeWidth={3} />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* กลุ่มโหมดสว่าง 8 สไตล์ */}
              <div>
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300 mb-2.5">
                  <Sun size={14} />
                  <span>โหมดพื้นสว่างพาสเทล — เฉพาะคิวเพลง (8 สไตล์)</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {lightThemes.map((preset) => {
                    const isSelected = queueThemeId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onSelectQueueTheme(preset.id)}
                        className={`relative p-2 rounded-2xl border-2 text-left transition-all ${
                          isSelected
                            ? 'border-amber-400 ring-2 ring-amber-400/35 scale-[1.02]'
                            : 'border-black/15 hover:border-white/75'
                        }`}
                        style={{ backgroundColor: preset.swatchBg }}
                      >
                        <div
                          className="h-7 rounded-lg mb-1.5 flex items-center justify-between px-2 border border-black/10"
                          style={{ backgroundColor: preset.swatchCard }}
                        >
                          <span
                            className="text-[11px] font-black leading-none"
                            style={{ color: preset.swatchText }}
                          >
                            Aa
                          </span>
                          <span
                            className="h-1.5 flex-1 mx-1.5 rounded-full opacity-80"
                            style={{ backgroundColor: preset.swatchText }}
                          />
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: preset.swatchAccent }}
                          />
                        </div>
                        <p
                          className="text-[11px] font-bold truncate"
                          style={{ color: preset.swatchText }}
                        >
                          {preset.name}
                        </p>
                        {isSelected && (
                          <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shadow">
                            <Check size={12} strokeWidth={3} />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* เลือกสีฟ้อนต์ในคิวเพลง (สำหรับโหมดพื้นสว่าง) */}
              {queueFontColorId && onSelectQueueFontColor && (
                <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">
                      สีตัวอักษรในคิวเพลง (โหมดพื้นสว่าง)
                    </span>
                    <span className="text-[10px] text-slate-400">
                      ส่วนบนตั้งแต่เลือก Playlist คงธีมเข้ม
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {QUEUE_FONT_COLOR_OPTIONS.map((opt) => {
                      const isSelected = queueFontColorId === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onSelectQueueFontColor(opt.id)}
                          className={`flex items-center gap-2 px-2.5 py-2 rounded-xl border text-xs font-bold transition-all ${
                            isSelected
                              ? 'bg-amber-400/20 border-amber-400 text-white shadow-sm'
                              : 'bg-black/30 border-white/10 text-slate-300 hover:border-white/30'
                          }`}
                        >
                          <span
                            className="w-4 h-4 rounded-full border border-white/40 shrink-0"
                            style={{ background: opt.swatch }}
                          />
                          <span className="truncate">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* สไลเดอร์ปรับความกว้างช่องคิวเพลงฝั่งขวา */}
              {typeof asideWidthPercent === 'number' && onChangeAsideWidth && (
                <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-white">
                      สัดส่วนความกว้างคิวเพลงฝั่งขวา (ลากเส้นแบ่งหน้าจอก็ได้)
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-black text-cyan-400">{asideWidthPercent}%</span>
                      <button
                        type="button"
                        onClick={() => onChangeAsideWidth(35)}
                        className="px-2 py-0.5 rounded-md bg-white/10 hover:bg-white/20 text-[10px] font-bold text-slate-200"
                      >
                        รีเซ็ต 35%
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={22}
                    max={50}
                    step={1}
                    value={asideWidthPercent}
                    onChange={(e) => onChangeAsideWidth(Number(e.target.value))}
                    className="w-full accent-cyan-400 cursor-pointer h-1.5"
                  />
                  <div className="flex justify-between text-[10px] text-slate-400">
                    <span>แคบ (22%)</span>
                    <span>มาตรฐาน (35%)</span>
                    <span>กว้าง (50%)</span>
                  </div>
                </div>
              )}

              {/* ตำแหน่งแสดงผลกล่องค้นหาบนจอคอมพิวเตอร์ */}
              {searchDisplayMode && onChangeSearchDisplayMode && (
                <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-cyan-300">
                    <Search size={14} />
                    <span>ตำแหน่งผลค้นหาบนจอคอมพิวเตอร์ (ไม่บังจอเพลง)</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {SEARCH_MODE_OPTIONS.map((opt) => {
                      const isSelected = searchDisplayMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onChangeSearchDisplayMode(opt.id)}
                          className={`p-2.5 rounded-xl border text-left transition-all ${
                            isSelected
                              ? 'bg-cyan-500/20 border-cyan-400 text-white'
                              : 'bg-black/30 border-white/10 text-slate-300 hover:border-white/30'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[11px] font-bold">{opt.title}</span>
                            {opt.badge && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded bg-cyan-400/20 text-cyan-300 font-bold shrink-0">
                                {opt.badge}
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] text-slate-400 mt-0.5 leading-snug">
                            {opt.desc}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: ปุ่มเปิด-ปิด ข้อความวิ่ง */}
          {activeTab === 'marquee' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between p-4 rounded-2xl bg-white/5 border border-white/10">
                <div>
                  <p className="text-sm font-bold text-white">แสดงแถบข้อความวิ่ง (Announce)</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    เปิดหรือปิดแถบข้อความประกาศ คิวเพลง และข้อความจากแขกด้านบนจอ
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAnnouncement(!showAnnouncement)}
                  className={`px-4 py-2 rounded-xl text-xs font-black uppercase border-2 transition-all shrink-0 ${
                    showAnnouncement
                      ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300 shadow-[0_0_12px_rgba(34,197,94,0.35)]'
                      : 'border-white/15 bg-black/30 text-slate-400'
                  }`}
                >
                  {showAnnouncement ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="flex items-center justify-between p-4 rounded-2xl bg-white/5 border border-white/10">
                <div>
                  <p className="text-sm font-bold text-white">วิ่งวนอัตโนมัติ (Loop Marquee)</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    ให้ข้อความเลื่อนวิ่งต่อเนื่องตลอดเวลา
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsLooping(!isLooping)}
                  className={`px-4 py-2 rounded-xl text-xs font-black uppercase border-2 transition-all shrink-0 ${
                    isLooping
                      ? 'border-cyan-500 bg-cyan-500/20 text-cyan-300 shadow-[0_0_12px_rgba(6,182,212,0.35)]'
                      : 'border-white/15 bg-black/30 text-slate-400'
                  }`}
                >
                  {isLooping ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>
          )}

          {/* TAB 3: ปรับแต่งสีขอบพรีเมียมเดิม */}
          {activeTab === 'border' && (
            <div className="space-y-3.5">
              <div className="flex justify-between items-center bg-black/35 p-3 rounded-xl border border-white/10">
                <span className="text-xs text-slate-300 font-bold">Background Color</span>
                <input
                  type="color"
                  value={boardTheme.bg}
                  onChange={(e) => setBoardTheme({ ...boardTheme, bg: e.target.value })}
                  className="w-9 h-9 rounded-lg cursor-pointer bg-transparent"
                />
              </div>

              <div className="flex justify-between items-center bg-black/35 p-3 rounded-xl border border-white/10">
                <span className="text-xs text-slate-300 font-bold">Neon &amp; Border Color</span>
                <input
                  type="color"
                  value={boardTheme.text}
                  onChange={(e) => setBoardTheme({ ...boardTheme, text: e.target.value })}
                  className="w-9 h-9 rounded-lg cursor-pointer bg-transparent"
                />
              </div>

              <div className="space-y-1.5 bg-black/35 p-3 rounded-xl border border-white/10">
                <div className="flex justify-between text-xs text-slate-300 font-bold">
                  <span>Glow Radius</span>
                  <span className="text-cyan-400 font-black">{boardTheme.glow}px</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="35"
                  value={boardTheme.glow}
                  onChange={(e) =>
                    setBoardTheme({ ...boardTheme, glow: parseInt(e.target.value, 10) })
                  }
                  className="w-full accent-cyan-400 cursor-pointer h-1.5"
                />
              </div>

              <div className="space-y-1.5 bg-black/35 p-3 rounded-xl border border-white/10">
                <div className="flex justify-between text-xs text-slate-300 font-bold">
                  <span>Neon Pulse Speed</span>
                  <span className="text-cyan-400 font-black">
                    {boardTheme.pulse === 0 ? 'STILL' : `${boardTheme.pulse}s`}
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="4"
                  step="0.5"
                  value={boardTheme.pulse}
                  onChange={(e) =>
                    setBoardTheme({ ...boardTheme, pulse: parseFloat(e.target.value) })
                  }
                  className="w-full accent-cyan-400 cursor-pointer h-1.5"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={onSaveBoardTheme}
                  className="flex-1 py-2.5 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs tracking-wider rounded-xl transition-all active:scale-95"
                >
                  บันทึกสีขอบพรีเมียม
                </button>
                <button
                  type="button"
                  onClick={onResetBoardTheme}
                  className="px-3.5 py-2.5 bg-red-950/30 hover:bg-red-950/60 text-red-400 border border-red-500/30 rounded-xl text-xs font-bold flex items-center gap-1 transition-all"
                  title="รีเซ็ตสีขอบกลับค่าเริ่มต้น"
                >
                  <RotateCcw size={14} />
                  <span>รีเซ็ต</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}