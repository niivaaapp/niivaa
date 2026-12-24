'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Mic2,
  MessageSquareText,
  Search,
  Link2,
  Send,
  CheckCircle2,
  AlertCircle,
  Music,
  Sparkles,
  Loader2,
  User,
} from 'lucide-react';

interface SearchSong {
  video_id: string;
  title: string;
  thumbnail_url: string;
  source?: 'stock' | 'youtube' | string;
}

const QUICK_MESSAGES = [
  'เสียงเพราะมากครับ!',
  'ขอเสียงปรบมือหน่อย',
  'สุขสันต์วันเกิดครับ',
  'ขอบคุณเจ้าภาพมากครับ',
  'ขออีกเพลงนะครับ',
];

function GuestRequestContent({ playlistId }: { playlistId: string }) {
  const searchParams = useSearchParams();
  const initialTab = searchParams.get('tab') === 'message' ? 'message' : 'song';

  const [activeTab, setActiveTab] = useState<'song' | 'message'>(initialTab);
  const [playlistName, setPlaylistName] = useState('กำลังโหลดข้อมูลห้อง...');
  const [playlistType, setPlaylistType] = useState<string>('');
  const [queueCount, setQueueCount] = useState<number>(0);
  const [roomError, setRoomError] = useState<string | null>(null);

  // ชื่อผู้ขอ/ผู้ส่ง (จำไว้ในเครื่องมือถือ ไม่ต้องพิมพ์ซ้ำ)
  const [guestName, setGuestName] = useState('');

  // แท็บขอเพลง
  const [songMode, setSongMode] = useState<'search' | 'url'>('search');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchSong[]>([]);
  const [searchHint, setSearchHint] = useState<string | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [isSubmittingSong, setIsSubmittingSong] = useState(false);

  // แท็บส่งข้อความขึ้นแถบวิ่ง
  const [messageText, setMessageText] = useState('');
  const [isSubmittingMsg, setIsSubmittingMsg] = useState(false);
  const [msgCooldown, setMsgCooldown] = useState(0);

  // แจ้งเตือนผลลัพธ์
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // โหลดข้อมูลห้องและชื่อที่เคยพิมพ์ไว้
  useEffect(() => {
    try {
      const saved = localStorage.getItem('niivaa_guest_name');
      if (saved) setGuestName(saved);
    } catch {
      // ignore
    }

    const loadRoom = async () => {
      try {
        const res = await fetch(`/api/guest/request?playlistId=${encodeURIComponent(playlistId)}`);
        const data = await res.json();
        if (!res.ok) {
          setRoomError(data.error || 'ไม่พบห้องนี้ในระบบ');
          return;
        }
        setPlaylistName(data.playlist?.name || 'NiiVaa SmartMedia');
        setPlaylistType(data.playlist?.type || '');
        setQueueCount(data.queueCount || 0);
      } catch {
        setRoomError('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่');
      }
    };
    loadRoom();
  }, [playlistId]);

  // นับถอยหลัง cooldown ส่งข้อความ
  useEffect(() => {
    if (msgCooldown <= 0) return;
    const t = setTimeout(() => setMsgCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [msgCooldown]);

  const saveName = (val: string) => {
    setGuestName(val);
    try {
      localStorage.setItem('niivaa_guest_name', val);
    } catch {
      // ignore
    }
  };

  const showToast = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 5000);
  };

  // ค้นหาเพลง
  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;

    setIsSearching(true);
    setSearchHint(null);
    try {
      const res = await fetch(
        `/api/guest/request?playlistId=${encodeURIComponent(playlistId)}&q=${encodeURIComponent(q)}`
      );
      const data = await res.json();
      if (!res.ok) {
        showToast('err', data.error || 'ค้นหาไม่สำเร็จ');
        return;
      }
      setSearchResults(data.results || []);
      if (data.hint) setSearchHint(data.hint);
      else if ((data.results || []).length === 0) {
        setSearchHint('ไม่พบเพลงที่ค้นหา ลองสลับไปแท็บ "วางลิงก์ YouTube" แทนได้ครับ');
      }
    } catch {
      showToast('err', 'เกิดข้อผิดพลาดระหว่างค้นหา');
    } finally {
      setIsSearching(false);
    }
  };

  // กดขอเพลงจากการค้นหา
  const handleQueueSong = async (song: SearchSong) => {
    if (isSubmittingSong) return;
    setIsSubmittingSong(true);
    try {
      const res = await fetch('/api/guest/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'song',
          playlistId,
          singerName: guestName,
          videoId: song.video_id,
          title: song.title,
          thumbnailUrl: song.thumbnail_url,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast('err', data.error || 'ส่งเพลงไม่สำเร็จ');
        return;
      }
      setQueueCount(data.queuePosition || queueCount + 1);
      showToast('ok', `ส่งเพลง "${data.title}" เข้าคิวแล้ว (รวม ${data.queuePosition} คิว)`);
      setSearchResults([]);
      setSearchQuery('');
    } catch {
      showToast('err', 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้');
    } finally {
      setIsSubmittingSong(false);
    }
  };

  // กดขอเพลงจากลิงก์ YouTube
  const handleQueueUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!youtubeUrl.trim() || isSubmittingSong) return;
    setIsSubmittingSong(true);
    try {
      const res = await fetch('/api/guest/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'song',
          playlistId,
          singerName: guestName,
          youtubeUrl: youtubeUrl.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast('err', data.error || 'ลิงก์ไม่ถูกต้องหรือส่งไม่สำเร็จ');
        return;
      }
      setQueueCount(data.queuePosition || queueCount + 1);
      setYoutubeUrl('');
      showToast('ok', `ส่งเพลง "${data.title}" เข้าคิวเรียบร้อย (รวม ${data.queuePosition} คิว)`);
    } catch {
      showToast('err', 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้');
    } finally {
      setIsSubmittingSong(false);
    }
  };

  // ส่งข้อความขึ้นแถบวิ่ง
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanMsg = messageText.trim();
    if (!cleanMsg || isSubmittingMsg || msgCooldown > 0) return;

    setIsSubmittingMsg(true);
    try {
      const res = await fetch('/api/guest/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'message',
          playlistId,
          senderName: guestName,
          message: cleanMsg,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast('err', data.error || 'ส่งข้อความไม่สำเร็จ');
        return;
      }
      setMessageText('');
      setMsgCooldown(5);
      showToast('ok', 'ส่งข้อความขึ้นหน้าจอเรียบร้อย! รอสักครู่ข้อความจะวิ่งบนแถบด้านบน');
    } catch {
      showToast('err', 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้');
    } finally {
      setIsSubmittingMsg(false);
    }
  };

  if (roomError) {
    return (
      <div className="min-h-screen bg-[#0a1128] text-white flex items-center justify-center p-6">
        <div className="bg-black/40 border border-red-500/40 rounded-3xl p-6 max-w-sm w-full text-center space-y-3">
          <AlertCircle className="mx-auto text-red-400" size={40} />
          <h1 className="text-lg font-black">ไม่สามารถเข้าห้องได้</h1>
          <p className="text-sm text-gray-300">{roomError}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#040a18] via-[#0a1128] to-[#050d20] text-white pb-10">
      <div className="max-w-md mx-auto px-4 pt-6 space-y-4">
        {/* Header */}
        <div className="rounded-3xl bg-[#07152e] border border-cyan-400/35 p-4 shadow-[0_0_25px_rgba(34,211,238,0.12)]">
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-[10px] font-black uppercase tracking-widest text-cyan-400 flex items-center gap-1">
              <Sparkles size={12} /> NiiVaa SmartMedia Live
            </span>
            {playlistType && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-500/20 text-teal-300 border border-teal-400/30">
                {playlistType === 'karaoke' ? 'โหมดคาราโอเกะ' : 'โหมดรับฟัง / สื่อ'}
              </span>
            )}
          </div>
          <h1 className="text-lg font-black text-white leading-snug">{playlistName}</h1>
          <p className="text-xs text-gray-300 mt-1 flex items-center gap-1.5">
            <Music size={13} className="text-amber-400" />
            คิวรอเล่นตอนนี้: <b className="text-amber-300">{queueCount}</b> รายการ
          </p>
        </div>

        {/* Toast แจ้งผล */}
        {feedback && (
          <div
            className={`p-3.5 rounded-2xl border text-xs font-bold flex items-start gap-2.5 animate-in fade-in slide-in-from-top-2 duration-200 ${
              feedback.type === 'ok'
                ? 'bg-emerald-950/70 border-emerald-400/50 text-emerald-200'
                : 'bg-red-950/70 border-red-400/50 text-red-200'
            }`}
          >
            {feedback.type === 'ok' ? (
              <CheckCircle2 size={16} className="text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle size={16} className="text-red-400 shrink-0 mt-0.5" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* ช่องระบุชื่อ */}
        <div className="bg-white/5 border border-white/10 rounded-2xl p-3 flex items-center gap-2.5">
          <User size={16} className="text-cyan-400 shrink-0" />
          <input
            type="text"
            maxLength={40}
            value={guestName}
            onChange={(e) => saveName(e.target.value)}
            placeholder="ชื่อของคุณ / เลขโต๊ะ (เช่น คุณเอก โต๊ะ 3)"
            className="flex-1 bg-transparent text-sm text-white placeholder-gray-400 outline-none font-medium"
          />
        </div>

        {/* ปุ่มสลับ 2 แท็บหลัก */}
        <div className="grid grid-cols-2 gap-2 bg-black/40 p-1.5 rounded-2xl border border-white/10">
          <button
            type="button"
            onClick={() => setActiveTab('song')}
            className={`py-3 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all ${
              activeTab === 'song'
                ? 'bg-cyan-500 text-black shadow-[0_0_15px_rgba(34,211,238,0.4)]'
                : 'text-gray-300 hover:text-white'
            }`}
          >
            <Mic2 size={16} />
            <span>ขอเพลงเข้าคิว</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('message')}
            className={`py-3 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all ${
              activeTab === 'message'
                ? 'bg-emerald-400 text-black shadow-[0_0_15px_rgba(52,211,153,0.4)]'
                : 'text-gray-300 hover:text-white'
            }`}
          >
            <MessageSquareText size={16} />
            <span>ส่งข้อความขึ้นจอ</span>
          </button>
        </div>

        {/* === แท็บ 1: ขอเพลง === */}
        {activeTab === 'song' && (
          <div className="bg-[#071329] border border-cyan-500/25 rounded-3xl p-4 space-y-4">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSongMode('search')}
                className={`flex-1 py-2 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 border transition-all ${
                  songMode === 'search'
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                    : 'bg-white/5 border-white/10 text-gray-300'
                }`}
              >
                <Search size={13} /> ค้นหาชื่อเพลง
              </button>
              <button
                type="button"
                onClick={() => setSongMode('url')}
                className={`flex-1 py-2 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 border transition-all ${
                  songMode === 'url'
                    ? 'bg-amber-400/20 border-amber-400 text-amber-300'
                    : 'bg-white/5 border-white/10 text-gray-300'
                }`}
              >
                <Link2 size={13} /> วางลิงก์ YouTube
              </button>
            </div>

            {songMode === 'search' ? (
              <div className="space-y-3">
                <form onSubmit={handleSearch} className="flex gap-2">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="พิมพ์ชื่อเพลง หรือ ศิลปิน..."
                    className="flex-1 bg-black/50 border border-white/15 focus:border-cyan-400 rounded-xl px-3.5 py-3 text-sm text-white outline-none"
                  />
                  <button
                    type="submit"
                    disabled={isSearching}
                    className="px-4 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-black text-xs flex items-center justify-center shrink-0 disabled:opacity-50"
                  >
                    {isSearching ? <Loader2 size={16} className="animate-spin" /> : 'ค้นหา'}
                  </button>
                </form>

                {searchHint && (
                  <p className="text-[11px] text-amber-300 text-center py-1">{searchHint}</p>
                )}

                {searchResults.length > 0 && (
                  <div className="space-y-2 max-h-[50vh] overflow-y-auto pr-1">
                    {searchResults.map((song) => (
                      <div
                        key={song.video_id}
                        className="flex items-center gap-2.5 p-2.5 rounded-2xl bg-white/5 border border-white/10"
                      >
                        <img
                          src={song.thumbnail_url}
                          alt=""
                          className="w-12 h-12 rounded-xl object-cover shrink-0"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold text-white line-clamp-2 leading-snug">
                            {song.title}
                          </p>
                          <span
                            className={`inline-block mt-1 text-[9px] font-black px-1.5 py-0.5 rounded ${
                              song.source === 'stock'
                                ? 'bg-amber-400 text-black'
                                : 'bg-red-600 text-white'
                            }`}
                          >
                            {song.source === 'stock' ? 'คลังพร้อมเล่น' : 'YouTube'}
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={isSubmittingSong}
                          onClick={() => handleQueueSong(song)}
                          className="px-3 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-black font-black text-[11px] shrink-0 disabled:opacity-50"
                        >
                          {isSubmittingSong ? '...' : '+ ส่งคิว'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <form onSubmit={handleQueueUrl} className="space-y-3">
                <p className="text-[11px] text-gray-300">
                  คัดลอกลิงก์เพลงจากแอป YouTube มาวางด้านล่าง เพื่อส่งเข้าคิวได้โดยตรงครับ
                </p>
                <input
                  type="url"
                  required
                  value={youtubeUrl}
                  onChange={(e) => setYoutubeUrl(e.target.value)}
                  placeholder="https://youtu.be/xxxx หรือ youtube.com/watch?v=..."
                  className="w-full bg-black/50 border border-white/15 focus:border-amber-400 rounded-xl px-3.5 py-3 text-sm text-white outline-none"
                />
                <button
                  type="submit"
                  disabled={isSubmittingSong || !youtubeUrl.trim()}
                  className="w-full py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-black text-xs flex items-center justify-center gap-2 disabled:opacity-50 transition-all"
                >
                  {isSubmittingSong ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <Send size={15} />
                  )}
                  <span>ส่งลิงก์นี้เข้าคิว</span>
                </button>
              </form>
            )}
          </div>
        )}

        {/* === แท็บ 2: ส่งข้อความขึ้นแถบวิ่ง === */}
        {activeTab === 'message' && (
          <form
            onSubmit={handleSendMessage}
            className="bg-[#071329] border border-emerald-500/30 rounded-3xl p-4 space-y-4"
          >
            <div className="space-y-1.5">
              <div className="flex justify-between items-center text-[11px]">
                <label className="font-bold text-emerald-300">
                  ข้อความที่จะวิ่งขึ้นจอด้านบน
                </label>
                <span className="text-gray-400 font-mono">{messageText.length}/120</span>
              </div>
              <textarea
                rows={3}
                maxLength={120}
                value={messageText}
                onChange={(e) => setMessageText(e.target.value)}
                placeholder="พิมพ์คำอวยพร ทักทาย หรือข้อความถึงผู้ร้อง..."
                className="w-full bg-black/50 border border-white/15 focus:border-emerald-400 rounded-2xl p-3.5 text-sm text-white outline-none resize-none"
              />
            </div>

            {/* ปุ่มข้อความด่วน */}
            <div className="space-y-1.5">
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                ข้อความด่วน (แตะเลือกได้เลย)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_MESSAGES.map((txt) => (
                  <button
                    key={txt}
                    type="button"
                    onClick={() => setMessageText(txt)}
                    className="px-2.5 py-1.5 rounded-full bg-white/5 hover:bg-emerald-500/20 border border-white/10 hover:border-emerald-400/50 text-[11px] text-gray-200 transition-colors"
                  >
                    {txt}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmittingMsg || msgCooldown > 0 || !messageText.trim()}
              className="w-full py-3.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 disabled:opacity-50 text-black font-black text-xs flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(52,211,153,0.3)] transition-all"
            >
              {isSubmittingMsg ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Send size={15} />
              )}
              <span>
                {msgCooldown > 0
                  ? `ส่งได้อีกครั้งใน ${msgCooldown} วินาที`
                  : 'ส่งข้อความขึ้นแถบวิ่งบนจอ'}
              </span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default function GuestPage({
  params,
}: {
  params: Promise<{ playlistId: string }>;
}) {
  const { playlistId } = React.use(params);
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0a1128] text-cyan-400 flex items-center justify-center text-sm font-bold">
          กำลังโหลดหน้าส่งเพลง...
        </div>
      }
    >
      <GuestRequestContent playlistId={playlistId} />
    </Suspense>
  );
}