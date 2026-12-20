'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  GripHorizontal,
  CheckCircle2,
  ListPlus,
  Play,
  Sparkles,
  Trash2,
  Maximize2,
  Minimize2,
} from 'lucide-react';

interface SearchResultItem {
  video_id: string;
  title: string;
  thumbnail_url: string;
  source?: 'stock' | 'youtube' | string;
}

interface FloatingSearchModalProps {
  query: string;
  results: SearchResultItem[];
  selectedResults: SearchResultItem[];
  onToggleSelect: (song: SearchResultItem) => void;
  onClearSelection: () => void;
  onBulkAction: (playNow: boolean) => void;
  onClose: () => void;
}

export default function FloatingSearchModal({
  query,
  results,
  selectedResults,
  onToggleSelect,
  onClearSelection,
  onBulkAction,
  onClose,
}: FloatingSearchModalProps) {
  // ตำแหน่งและขนาดเริ่มต้น (วางครึ่งล่างของจอ ไม่บังวิดีโอ)
  const [pos, setPos] = useState({ x: 32, y: 380 });
  const [size, setSize] = useState({ width: 720, height: 340 });
  const [isExpanded, setIsExpanded] = useState(false);

  const dragRef = useRef<{
    type: 'drag' | 'resize' | null;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  }>({
    type: null,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
    origW: 0,
    origH: 0,
  });

  // จัดตำแหน่งเริ่มต้นให้อยู่ครึ่งล่างและพอดีกับขนาดหน้าจอจริง
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const initW = Math.min(760, Math.max(320, vw - 40));
    const initH = Math.min(360, Math.max(260, Math.floor(vh * 0.44)));
    const initX = Math.max(16, Math.floor((vw - initW) / 2) - (vw >= 1024 ? 160 : 0));
    const initY = Math.max(80, vh - initH - 24);

    setSize({ width: initW, height: initH });
    setPos({ x: initX, y: initY });
  }, []);

  // จัดการลากย้าย (Drag) และปรับขนาด (Resize)
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      const state = dragRef.current;
      if (!state.type) return;

      const dx = e.clientX - state.startX;
      const dy = e.clientY - state.startY;

      if (state.type === 'drag') {
        const nextX = Math.max(8, Math.min(window.innerWidth - 200, state.origX + dx));
        const nextY = Math.max(8, Math.min(window.innerHeight - 100, state.origY + dy));
        setPos({ x: nextX, y: nextY });
      } else if (state.type === 'resize') {
        const nextW = Math.max(320, Math.min(window.innerWidth - state.origX - 12, state.origW + dx));
        const nextH = Math.max(220, Math.min(window.innerHeight - state.origY - 12, state.origH + dy));
        setSize({ width: nextW, height: nextH });
      }
    };

    const handleMouseUp = () => {
      dragRef.current.type = null;
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  if (results.length === 0) return null;

  const startDrag = (e: React.MouseEvent) => {
    if (isExpanded) return;
    dragRef.current = {
      type: 'drag',
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
      origW: size.width,
      origH: size.height,
    };
  };

  const startResize = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isExpanded) return;
    dragRef.current = {
      type: 'resize',
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
      origW: size.width,
      origH: size.height,
    };
  };

  return (
    <div
      style={
        isExpanded
          ? { left: 16, right: 16, bottom: 16, height: '55vh' }
          : { left: pos.x, top: pos.y, width: size.width, height: size.height }
      }
      className="fixed z-[9500] flex flex-col rounded-2xl bg-[#071124]/95 backdrop-blur-xl border border-cyan-400/50 shadow-[0_12px_45px_rgba(0,0,0,0.85),0_0_25px_rgba(34,211,238,0.2)] overflow-hidden animate-in fade-in zoom-in-95 duration-200 select-none"
    >
      {/* 1. แถบหัวกล่อง (ลากเพื่อย้ายตำแหน่งได้) */}
      <div
        onMouseDown={startDrag}
        className="flex items-center justify-between gap-3 px-4 py-2.5 bg-gradient-to-r from-[#0a1a35] via-[#0d2240] to-[#08162c] border-b border-cyan-500/25 cursor-move shrink-0"
      >
        <div className="flex items-center gap-2 min-w-0">
          <GripHorizontal className="text-cyan-400/70 shrink-0" size="{16}"/>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs sm:text-sm font-black text-white truncate">
                ผลการค้นหา: &ldquo;{query}&rdquo;
              </span>
              <span className="text-[10px] font-mono bg-cyan-500/20 text-cyan-300 border border-cyan-400/30 px-2 py-0.5 rounded-full shrink-0">
                {results.length} รายการ
              </span>
            </div>
            {/* คำอธิบายเล็กๆ แจ้งว่าเลือกได้หลายรายการ */}
            <p className="text-[10px] text-amber-300/90 flex items-center gap-1 mt-0.5">
              <Sparkles className="shrink-0" size="{10}"/>
              <span>สามารถคลิกเลือกได้หลายรายการพร้อมกัน เพื่อแทรกเข้าคิวในครั้งเดียว (ลากแถบนี้เพื่อย้ายตำแหน่ง)</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsExpanded(!isExpanded);
            }}
            className="p-1.5 rounded-lg bg-white/5 hover:bg-cyan-500/20 text-cyan-300 border border-white/10 transition-colors"
            title={isExpanded ? 'ย่อกลับขนาดเดิม' : 'ขยายเต็มความกว้างครึ่งล่าง'}
          >
            {isExpanded ? <Minimize2 size="{14}"/> : <Maximize2 size="{14}"/>}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            className="p-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/30 text-red-400 border border-red-500/30 transition-colors"
            title="ปิดหน้าต่างค้นหา (Esc)"
          >
            <X size="{14}"/>
          </button>
        </div>
      </div>

      {/* 2. รายการผลการค้นหา (เลื่อนได้) */}
      <div className="flex-1 overflow-y-auto custom-scrollbar p-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {results.map((s) => {
            const selectedIdx = selectedResults.findIndex((r) => r.video_id === s.video_id);
            const isSelected = selectedIdx !== -1;

            return (
              <div
                key={s.video_id}
                onClick={() => onToggleSelect(s)}
                className={`flex items-center gap-2.5 p-2.5 rounded-xl border transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-cyan-500/20 border-cyan-400 shadow-[0_0_14px_rgba(34,211,238,0.28)]'
                    : 'bg-white/[0.04] border-white/5 hover:bg-white/[0.09] hover:border-cyan-500/30'
                }`}
              >
                <div className="relative shrink-0">
                  <img
                    src={s.thumbnail_url}
                    alt=""
                    className="w-12 h-12 rounded-lg object-cover border border-white/10"
                  />
                  <span
                    className={`absolute -top-1.5 -right-1.5 px-1.5 py-0.5 rounded text-[8px] font-black shadow ${
                      s.source === 'stock'
                        ? 'bg-amber-400 text-black'
                        : 'bg-red-600 text-white'
                    }`}
                  >
                    {s.source === 'stock' ? 'STK' : 'YT'}
                  </span>
                </div>

                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold text-white line-clamp-2 leading-snug">
                    {s.title}
                  </p>
                </div>

                {isSelected ? (
                  <div className="flex items-center gap-1 shrink-0 bg-cyan-400 text-black font-black text-[10px] px-2 py-1 rounded-full">
                    <CheckCircle2 size="{12}"/>
                    <span>{selectedIdx + 1}</span>
                  </div>
                ) : (
                  <div className="w-5 h-5 rounded-full border border-white/20 shrink-0" />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. แถบปุ่มคำสั่งด้านล่าง (แทรกเข้าคิว / แทรกเล่นทันที) */}
      <div className="px-4 py-2.5 bg-[#050d1c] border-t border-white/10 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="text-[11px] font-bold text-gray-300">
          {selectedResults.length > 0 ? (
            <span>
              เลือกแล้ว <b className="text-cyan-400 text-sm">{selectedResults.length}</b> รายการ
            </span>
          ) : (
            <span className="text-gray-400">คลิกที่เพลงด้านบนเพื่อเลือกอย่างน้อย 1 รายการ</span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {selectedResults.length > 0 && (
            <button
              type="button"
              onClick={onClearSelection}
              className="px-3 py-2 rounded-xl bg-white/5 hover:bg-red-500/20 text-gray-300 hover:text-red-300 border border-white/10 text-xs font-bold flex items-center gap-1.5 transition-all"
              title="ล้างรายการที่เลือก"
            >
              <Trash2 size="{13}"/>
              <span className="hidden sm:inline">ล้างที่เลือก</span>
            </button>
          )}

          <button
            type="button"
            disabled={selectedResults.length === 0}
            onClick={() => onBulkAction(false)}
            className="px-4 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 disabled:opacity-40 disabled:cursor-not-allowed text-black font-black text-xs flex items-center gap-1.5 shadow-[0_0_15px_rgba(20,184,166,0.35)] transition-all active:scale-95"
          >
            <ListPlus size="{15}"/>
            <span>แทรกเข้าคิว {selectedResults.length > 0 ? `(${selectedResults.length})` : ''}</span>
          </button>

          <button
            type="button"
            disabled={selectedResults.length === 0}
            onClick={() => onBulkAction(true)}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 hover:from-cyan-300 hover:to-blue-400 disabled:opacity-40 disabled:cursor-not-allowed text-black font-black text-xs flex items-center gap-1.5 shadow-[0_0_15px_rgba(34,211,238,0.4)] transition-all active:scale-95"
          >
            <Play fill="currentColor" size="{14}"/>
            <span>แทรกเล่นทันที</span>
          </button>
        </div>
      </div>

      {/* มุมขวาล่างสำหรับดึงปรับขนาด (Resize Handle) */}
      {!isExpanded && (
        <div
          onMouseDown={startResize}
          title="ลากเพื่อปรับขนาดหน้าต่าง"
          className="absolute bottom-0 right-0 w-5 h-5 cursor-nwse-resize flex items-end justify-end p-1 group"
        >
          <div className="w-2.5 h-2.5 border-r-2 border-b-2 border-cyan-400/60 group-hover:border-cyan-300 rounded-br-sm" />
        </div>
      )}
    </div>
  );
}