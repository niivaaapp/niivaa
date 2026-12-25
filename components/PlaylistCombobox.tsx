'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';
import { ChevronDown, Search, X, Check, ListMusic } from 'lucide-react';
import type { KaraokeThemePreset } from '@/lib/karaokeThemes';

export interface PlaylistOption {
  id: string;
  name: string;
  tracks_count?: number;
}

interface PlaylistComboboxProps {
  playlists: PlaylistOption[];
  currentPlaylistId: string;
  onSelect: (playlistId: string) => void;
  theme: KaraokeThemePreset;
}

export default function PlaylistCombobox({
  playlists,
  currentPlaylistId,
  onSelect,
  theme,
}: PlaylistComboboxProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const currentPlaylist = useMemo(
    () => playlists.find((p) => p.id === currentPlaylistId),
    [playlists, currentPlaylistId]
  );

  const filteredPlaylists = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return playlists;
    return playlists.filter((p) => p.name.toLowerCase().includes(q));
  }, [playlists, searchTerm]);

  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => inputRef.current?.focus(), 50);
      return () => clearTimeout(timer);
    } else {
      setSearchTerm('');
    }
  }, [isOpen]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const isLight = theme.mode === 'light';

  return (
    <div ref={containerRef} className="relative w-full">
      {/* ปุ่มเปิด Dropdown */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-left transition-all ${theme.input}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <ListMusic
            size={15}
            className={`shrink-0 ${isLight ? 'text-teal-600' : 'text-cyan-400'}`}
          />
          <span className="text-xs sm:text-sm font-bold truncate">
            {currentPlaylist
              ? `${currentPlaylist.name} (${currentPlaylist.tracks_count || 0} เพลง)`
              : 'เลือกเพลย์ลิสต์...'}
          </span>
        </div>
        <ChevronDown
          size={16}
          className={`shrink-0 transition-transform duration-200 ${
            isOpen ? 'rotate-180' : ''
          } ${isLight ? 'text-slate-500' : 'text-cyan-400'}`}
        />
      </button>

      {/* กล่องรายการ + ช่องพิมพ์ค้นหา */}
      {isOpen && (
        <div
          className={`absolute left-0 right-0 mt-1.5 z-50 rounded-2xl border shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150 ${theme.dropdown}`}
        >
          {/* ช่องค้นหาเพลย์ลิสต์ */}
          <div className={`p-2 border-b ${theme.divider}`}>
            <div className="relative">
              <Search
                size={14}
                className={`absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none ${
                  isLight ? 'text-slate-400' : 'text-cyan-400/70'
                }`}
              />
              <input
                ref={inputRef}
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="พิมพ์ค้นหาชื่อเพลย์ลิสต์..."
                className={`w-full pl-8 pr-7 py-2 rounded-lg border text-xs font-semibold outline-none ${theme.input}`}
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className={`absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded ${
                    isLight ? 'text-slate-400 hover:text-slate-700' : 'text-white/40 hover:text-white'
                  }`}
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>

          {/* รายการผลลัพธ์ */}
          <div className="max-h-64 overflow-y-auto custom-scrollbar p-1.5 space-y-1">
            {filteredPlaylists.length === 0 ? (
              <div className={`py-6 text-center text-xs ${theme.textSecondary}`}>
                ไม่พบเพลย์ลิสต์ที่ตรงกับ &ldquo;{searchTerm}&rdquo;
              </div>
            ) : (
              filteredPlaylists.map((p) => {
                const isSelected = p.id === currentPlaylistId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      if (p.id !== currentPlaylistId) {
                        onSelect(p.id);
                      }
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left transition-all text-xs ${
                      isSelected
                        ? `${theme.cardActive} font-black`
                        : `${theme.cardHover} font-semibold`
                    }`}
                  >
                    <span className={`truncate ${theme.textPrimary}`}>{p.name}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded-md border ${theme.badge}`}
                      >
                        {p.tracks_count || 0}
                      </span>
                      {isSelected && (
                        <Check
                          size={14}
                          className={isLight ? 'text-teal-600' : 'text-cyan-400'}
                        />
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}