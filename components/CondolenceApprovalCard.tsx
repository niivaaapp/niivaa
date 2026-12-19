'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { createClient } from '@/utils/supabase/client';
import {
  MessageSquareHeart,
  CheckCircle2,
  XCircle,
  EyeOff,
  ChevronDown,
  ChevronRight,
  Loader2,
  Clock,
  Building2,
  RefreshCw,
  Bell,
  Volume2,
  VolumeX,
  Zap,
  ShieldCheck,
  X,
} from 'lucide-react';

interface PortalCondolenceRow {
  id: string;
  event_id: string;
  submission_type: string;
  sender_name: string;
  organization: string | null;
  contact_phone: string | null;
  message: string | null;
  payload: Record<string, any> | null;
  status: string | null;
  created_at: string | null;
}

interface CondolenceApprovalCardProps {
  eventId: string;
  defaultCollapsed?: boolean;
  onAutoPublishChange?: (enabled: boolean) => void;
}

const SOUND_PREF_KEY = 'niivaa_condolence_sound';

export default function CondolenceApprovalCard({
  eventId,
  defaultCollapsed = true,
  onAutoPublishChange,
}: CondolenceApprovalCardProps) {
  const supabase = useMemo(() => createClient(), []);
  const sectionRef = useRef<HTMLElement | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [rows, setRows] = useState<PortalCondolenceRow[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(defaultCollapsed);
  const [filterTab, setFilterTab] = useState<'all' | 'approved' | 'pending' | 'rejected'>('all');
  const [processingId, setProcessingId] = useState<string | null>(null);

  // ตั้งค่าโหมดแสดงผล (default = true: ปล่อยขึ้นจอได้เลย)
  const [autoPublish, setAutoPublish] = useState<boolean>(true);
  const [isSavingMode, setIsSavingMode] = useState<boolean>(false);

  // การแจ้งเตือนเจ้าภาพ
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [latestToast, setLatestToast] = useState<PortalCondolenceRow | null>(null);

  const soundEnabledRef = useRef(soundEnabled);
  const isCollapsedRef = useRef(isCollapsed);
  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);
  useEffect(() => {
    isCollapsedRef.current = isCollapsed;
  }, [isCollapsed]);

  // โหลดค่าเปิด/ปิดเสียงจากเบราว์เซอร์
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SOUND_PREF_KEY);
      if (saved === '0') setSoundEnabled(false);
    } catch {
      // ข้ามหากเบราว์เซอร์บล็อก localStorage
    }
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const playGentleChime = useCallback(() => {
    if (!soundEnabledRef.current || typeof window === 'undefined') return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;

      const playTone = (freq: number, start: number, duration: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.08, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + duration);
      };

      playTone(523.25, now, 0.25); // C5
      playTone(659.25, now + 0.14, 0.35); // E5
      setTimeout(() => ctx.close().catch(() => {}), 800);
    } catch {
      // เบราว์เซอร์อาจบล็อกเสียงก่อนผู้ใช้คลิกบนหน้าเว็บครั้งแรก
    }
  }, []);

  const toggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SOUND_PREF_KEY, next ? '1' : '0');
      } catch {
        // ข้ามหากเขียน localStorage ไม่ได้
      }
      return next;
    });
  };

  const showToastForRow = useCallback((row: PortalCondolenceRow) => {
    setLatestToast(row);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setLatestToast(null);
    }, 8000);
  }, []);

  const fetchCondolences = useCallback(async () => {
    if (!eventId) return;
    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from('funeral_guest_portal')
        .select(
          'id, event_id, submission_type, sender_name, organization, contact_phone, message, payload, status, created_at'
        )
        .eq('event_id', eventId)
        .eq('submission_type', 'condolence')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setRows((data as PortalCondolenceRow[]) || []);
    } catch (err) {
      console.error('Fetch condolences error:', err);
    } finally {
      setIsLoading(false);
    }
  }, [eventId, supabase]);

  const fetchAutoPublishSetting = useCallback(async () => {
    if (!eventId) return;
    try {
      const { data, error } = await supabase
        .from('events')
        .select('meta_data')
        .eq('id', eventId)
        .single();
      if (error) throw error;
      setAutoPublish(data?.meta_data?.condolence_auto_publish !== false);
    } catch (err) {
      console.error('Fetch condolence setting error:', err);
    }
  }, [eventId, supabase]);

  useEffect(() => {
    setUnreadCount(0);
    setLatestToast(null);
    setRows([]);
    fetchCondolences();
    fetchAutoPublishSetting();
  }, [eventId, fetchCondolences, fetchAutoPublishSetting]);

  // Realtime: แจ้งเตือนเจ้าภาพเฉพาะตอน INSERT ข้อความใหม่ และซิงก์ข้อมูลตอน UPDATE/DELETE
  useEffect(() => {
    if (!eventId) return;
    const channel = supabase
      .channel(`portal_condolences_${eventId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'funeral_guest_portal',
          filter: `event_id=eq.${eventId}`,
        },
        (payload) => {
          const newRow = payload.new as PortalCondolenceRow | undefined;
          const oldRow = payload.old as { id?: string; submission_type?: string } | undefined;

          const isCondolence =
            newRow?.submission_type === 'condolence' ||
            oldRow?.submission_type === 'condolence';

          // กรณี DELETE อาจมีแค่ old.id ให้รีเฟรชเสมอเพื่อให้ตรงฐานข้อมูล
          if (payload.eventType === 'DELETE' || isCondolence) {
            fetchCondolences();
          }

          if (payload.eventType === 'INSERT' && newRow?.submission_type === 'condolence') {
            if (isCollapsedRef.current) {
              setUnreadCount((c) => c + 1);
            }
            showToastForRow(newRow);
            playGentleChime();
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [eventId, supabase, fetchCondolences, showToastForRow, playGentleChime]);

  const handleToggleAutoPublish = async () => {
    if (!eventId || isSavingMode) return;
    setIsSavingMode(true);
    try {
      const { data: latestEvt, error: fetchErr } = await supabase
        .from('events')
        .select('meta_data')
        .eq('id', eventId)
        .single();
      if (fetchErr) throw fetchErr;

      const nextVal = !autoPublish;
      const updatedMeta = {
        ...(latestEvt?.meta_data || {}),
        condolence_auto_publish: nextVal,
      };

      const { error: updErr } = await supabase
        .from('events')
        .update({ meta_data: updatedMeta })
        .eq('id', eventId);
      if (updErr) throw updErr;

      setAutoPublish(nextVal);
      onAutoPublishChange?.(nextVal);
    } catch (err: any) {
      alert(`บันทึกการตั้งค่าไม่สำเร็จ: ${err?.message || 'กรุณาลองใหม่อีกครั้ง'}`);
    } finally {
      setIsSavingMode(false);
    }
  };

  const pendingCount = useMemo(
    () => rows.filter((r) => !r.status || r.status === 'pending').length,
    [rows]
  );
  const approvedCount = useMemo(
    () => rows.filter((r) => r.status === 'approved').length,
    [rows]
  );
  const rejectedCount = useMemo(
    () => rows.filter((r) => r.status === 'rejected').length,
    [rows]
  );

  const visibleRows = useMemo(() => {
    if (filterTab === 'pending') return rows.filter((r) => !r.status || r.status === 'pending');
    if (filterTab === 'approved') return rows.filter((r) => r.status === 'approved');
    if (filterTab === 'rejected') return rows.filter((r) => r.status === 'rejected');
    return rows;
  }, [rows, filterTab]);

  const handleToggleCollapse = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      if (!next) setUnreadCount(0);
      return next;
    });
  };

  const handleOpenFromToast = (row: PortalCondolenceRow) => {
    setIsCollapsed(false);
    setUnreadCount(0);
    setFilterTab(row.status === 'approved' ? 'approved' : 'pending');
    setLatestToast(null);
    sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleApprove = async (row: PortalCondolenceRow) => {
    if (!eventId || processingId) return;
    if (!row.message?.trim()) {
      alert('รายการนี้ไม่มีเนื้อหาข้อความ');
      return;
    }

    setProcessingId(row.id);
    const prevStatus = row.status || 'pending';

    try {
      const { data: lockedRow, error: lockErr } = await supabase
        .from('funeral_guest_portal')
        .update({ status: 'approved' })
        .eq('id', row.id)
        .or('status.is.null,status.neq.approved')
        .select('id, payload')
        .maybeSingle();

      if (lockErr) throw lockErr;
      if (!lockedRow) {
        await fetchCondolences();
        return;
      }

      const displaySender = row.organization?.trim()
        ? `${row.sender_name.trim()} • ${row.organization.trim()}`
        : row.sender_name.trim();

      const { data: insertedMsg, error: msgErr } = await supabase
        .from('event_live_messages')
        .insert([
          {
            event_id: eventId,
            message_text: row.message.trim(),
            sender_name: displaySender,
            sender_role: 'guest',
            target_screen: 'all',
            is_approved: true,
          },
        ])
        .select('id')
        .single();

      if (msgErr) {
        await supabase
          .from('funeral_guest_portal')
          .update({ status: prevStatus })
          .eq('id', row.id);
        throw msgErr;
      }

      const nextPayload = {
        ...(lockedRow.payload || {}),
        live_message_id: String(insertedMsg.id),
      };
      const { error: payloadErr } = await supabase
        .from('funeral_guest_portal')
        .update({ payload: nextPayload })
        .eq('id', row.id);
      if (payloadErr) {
        console.warn('Could not save live_message_id:', payloadErr.message);
      }

      setRows((prev) =>
        prev.map((r) =>
          r.id === row.id ? { ...r, status: 'approved', payload: nextPayload } : r
        )
      );
      if (latestToast?.id === row.id) setLatestToast(null);
    } catch (err: any) {
      alert(`อนุมัติไม่สำเร็จ: ${err?.message || 'กรุณาลองใหม่อีกครั้ง'}`);
    } finally {
      setProcessingId(null);
    }
  };

  const handleRejectOrHide = async (row: PortalCondolenceRow) => {
    if (!eventId || processingId) return;
    setProcessingId(row.id);

    try {
      // กันกรณีผู้ใช้กด "ซ่อนทันที" จาก Toast ก่อนที่ trigger หลัง insert จะอัปเดต payload เสร็จ
      let liveMsgId = row.payload?.live_message_id;
      if (!liveMsgId && row.status === 'approved') {
        const { data: latestRow } = await supabase
          .from('funeral_guest_portal')
          .select('payload')
          .eq('id', row.id)
          .maybeSingle();
        liveMsgId = latestRow?.payload?.live_message_id;
      }

      if (liveMsgId) {
        const { error: delErr } = await supabase
          .from('event_live_messages')
          .delete()
          .eq('id', String(liveMsgId))
          .eq('event_id', eventId);
        if (delErr) {
          throw new Error(
            `ไม่สามารถนำข้อความออกจากจอได้ (${delErr.message}) — กรุณาตรวจสิทธิ์ DELETE บนตาราง event_live_messages`
          );
        }
      }

      const nextPayload = { ...(row.payload || {}) };
      delete nextPayload.live_message_id;

      const { error: updErr } = await supabase
        .from('funeral_guest_portal')
        .update({ status: 'rejected', payload: nextPayload })
        .eq('id', row.id);
      if (updErr) throw updErr;

      setRows((prev) =>
        prev.map((r) =>
          r.id === row.id ? { ...r, status: 'rejected', payload: nextPayload } : r
        )
      );
      if (latestToast?.id === row.id) setLatestToast(null);
    } catch (err: any) {
      alert(`ดำเนินการไม่สำเร็จ: ${err?.message || 'กรุณาลองใหม่อีกครั้ง'}`);
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <>
      {/* แจ้งเตือน Toast มุมขวาบนเมื่อมีคำไว้อาลัยใหม่เข้ามา */}
      {latestToast && (
        <div className="fixed top-20 right-4 z-[180] w-[calc(100vw-2rem)] max-w-sm bg-[#0b1430] border border-cyan-400/50 border-l-[5px] border-l-amber-400 rounded-2xl shadow-2xl p-3.5 text-slate-100">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] font-black text-amber-300">
              <Bell size={14} className="animate-pulse shrink-0" />
              <span>คำไว้อาลัยใหม่จาก E-Card</span>
              <span
                className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                  latestToast.status === 'approved'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : 'bg-amber-500/20 text-amber-200 border border-amber-500/30'
                }`}
              >
                {latestToast.status === 'approved' ? 'ขึ้นจอแล้ว' : 'รออนุมัติ'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setLatestToast(null)}
              className="text-slate-400 hover:text-white p-0.5"
              title="ปิดแจ้งเตือน"
            >
              <X size={14} />
            </button>
          </div>

          <p className="text-xs font-bold text-white mt-1.5 line-clamp-2 leading-relaxed">
            {latestToast.message || '-'}
          </p>
          <p className="text-[11px] text-cyan-300 mt-1 truncate">
            จาก: {latestToast.sender_name}
            {latestToast.organization ? ` • ${latestToast.organization}` : ''}
          </p>

          <div className="mt-2.5 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleOpenFromToast(latestToast)}
              className="flex-1 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-[11px] font-bold transition-colors"
            >
              ดูข้อความ
            </button>
            {latestToast.status === 'approved' ? (
              <button
                type="button"
                disabled={processingId === latestToast.id}
                onClick={() => handleRejectOrHide(latestToast)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-red-900/70 text-red-200 border border-red-500/30 text-[11px] font-bold flex items-center gap-1 transition-colors"
              >
                <EyeOff size={12} /> ซ่อนทันที
              </button>
            ) : (
              <button
                type="button"
                disabled={processingId === latestToast.id}
                onClick={() => handleApprove(latestToast)}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1 transition-colors"
              >
                <CheckCircle2 size={12} /> อนุมัติ
              </button>
            )}
          </div>
        </div>
      )}

      <section
        ref={sectionRef}
        className="bg-[#0b1430]/90 backdrop-blur-md border border-amber-500/35 border-l-[5px] border-l-amber-400 rounded-2xl overflow-hidden shadow-xl scroll-mt-24"
      >
        {/* Header (กดชื่อการ์ดหรือลูกศรเพื่อพับ/กาง) */}
        <div className="px-4 sm:px-5 py-3.5 bg-amber-950/25 border-b border-amber-500/20 flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={handleToggleCollapse}
            className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer hover:brightness-110"
          >
            <div className="p-2 rounded-xl bg-black/40 text-amber-300 shrink-0 relative">
              <MessageSquareHeart size={17} />
              {unreadCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-black flex items-center justify-center border border-[#0b1430]">
                  {unreadCount}
                </span>
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-xs sm:text-sm font-black text-amber-300 leading-snug flex flex-wrap items-center gap-2">
                <span>คำไว้อาลัยจากหน้า E-Card</span>
                {unreadCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-black animate-pulse">
                    ใหม่ {unreadCount}
                  </span>
                )}
                {pendingCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-400 text-black text-[10px] font-black">
                    รออนุมัติ {pendingCount}
                  </span>
                )}
              </h2>
              <p className="text-[11px] text-slate-300 mt-0.5">
                ทั้งหมด <strong className="text-cyan-300">{rows.length}</strong> • ขึ้นจอแล้ว{' '}
                <strong className="text-emerald-300">{approvedCount}</strong> • ซ่อนอยู่{' '}
                <strong className="text-slate-400">{rejectedCount}</strong>
              </p>
            </div>
          </button>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {/* สวิตช์สลับโหมด ปล่อยขึ้นจอเลย / รออนุมัติ */}
            <button
              type="button"
              disabled={isSavingMode}
              onClick={handleToggleAutoPublish}
              className={`px-2.5 py-1.5 rounded-lg text-[10px] sm:text-[11px] font-bold border flex items-center gap-1 transition-all whitespace-nowrap disabled:opacity-40 ${
                autoPublish
                  ? 'bg-emerald-600/20 border-emerald-400/50 text-emerald-200 hover:bg-emerald-600/35'
                  : 'bg-amber-500/20 border-amber-400/50 text-amber-200 hover:bg-amber-500/35'
              }`}
              title="กดเพื่อสลับระหว่างปล่อยขึ้นจออัตโนมัติ กับรอเจ้าภาพอนุมัติก่อนขึ้นจอ"
            >
              {isSavingMode ? (
                <Loader2 size={12} className="animate-spin" />
              ) : autoPublish ? (
                <Zap size={12} />
              ) : (
                <ShieldCheck size={12} />
              )}
              {autoPublish ? 'ขึ้นจออัตโนมัติ (Default)' : 'รออนุมัติก่อนขึ้นจอ'}
            </button>

            <button
              type="button"
              onClick={toggleSound}
              className={`p-1.5 rounded-lg border transition-colors ${
                soundEnabled
                  ? 'bg-black/40 hover:bg-black/60 text-amber-300 border-white/10'
                  : 'bg-black/30 text-slate-500 border-white/5'
              }`}
              title={soundEnabled ? 'ปิดเสียงแจ้งเตือนเมื่อมีข้อความใหม่' : 'เปิดเสียงแจ้งเตือนเมื่อมีข้อความใหม่'}
            >
              {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
            </button>

            <button
              type="button"
              onClick={fetchCondolences}
              disabled={isLoading}
              className="p-1.5 rounded-lg bg-black/40 hover:bg-black/60 text-cyan-300 border border-white/10 transition-colors disabled:opacity-40"
              title="โหลดข้อความล่าสุด"
            >
              <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
            </button>

            <button
              type="button"
              onClick={handleToggleCollapse}
              className="p-1.5 rounded-lg bg-black/40 hover:bg-black/60 text-amber-300 border border-white/10 transition-colors"
              title={isCollapsed ? 'กางการ์ด' : 'พับการ์ด'}
            >
              {isCollapsed ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
            </button>
          </div>
        </div>

        {/* เนื้อหา */}
        {!isCollapsed && (
          <div className="p-4 space-y-3">
            {/* แท็บกรอง */}
            <div className="flex flex-wrap items-center gap-1.5 bg-black/40 p-1 rounded-xl border border-white/10 w-fit text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setFilterTab('all')}
                className={`px-3 py-1 rounded-lg transition-colors ${
                  filterTab === 'all' ? 'bg-teal-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                ทั้งหมด ({rows.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterTab('approved')}
                className={`px-3 py-1 rounded-lg transition-colors ${
                  filterTab === 'approved'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                ขึ้นจอแล้ว ({approvedCount})
              </button>
              <button
                type="button"
                onClick={() => setFilterTab('pending')}
                className={`px-3 py-1 rounded-lg transition-colors ${
                  filterTab === 'pending'
                    ? 'bg-amber-500 text-black'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                รออนุมัติ ({pendingCount})
              </button>
              <button
                type="button"
                onClick={() => setFilterTab('rejected')}
                className={`px-3 py-1 rounded-lg transition-colors ${
                  filterTab === 'rejected'
                    ? 'bg-slate-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                ซ่อนแล้ว ({rejectedCount})
              </button>
            </div>

            {isLoading && rows.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                <Loader2 size={14} className="animate-spin text-amber-400" /> กำลังโหลดคำไว้อาลัย...
              </div>
            ) : visibleRows.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-white/10 rounded-xl">
                ไม่มีข้อความคำไว้อาลัยในหมวดนี้
              </div>
            ) : (
              <div className="space-y-2 max-h-[380px] overflow-y-auto custom-scrollbar pr-1">
                {visibleRows.map((row) => {
                  const isBusy = processingId === row.id;
                  const isApproved = row.status === 'approved';
                  const isRejected = row.status === 'rejected';

                  return (
                    <div
                      key={row.id}
                      className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isApproved
                          ? 'bg-emerald-950/20 border-emerald-500/35'
                          : isRejected
                            ? 'bg-black/30 border-white/10 opacity-65'
                            : 'bg-black/45 border-amber-500/30'
                      }`}
                    >
                      <div className="min-w-0 space-y-1 flex-1">
                        <p className="text-sm text-white font-semibold leading-relaxed">
                          {row.message || '-'}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-300">
                          <span className="font-bold text-cyan-300">{row.sender_name}</span>
                          {row.organization && (
                            <span className="inline-flex items-center gap-1 text-teal-300">
                              <Building2 size={11} /> {row.organization}
                            </span>
                          )}
                          {row.created_at && (
                            <span className="inline-flex items-center gap-1 text-slate-400">
                              <Clock size={11} />
                              {new Date(row.created_at).toLocaleString('th-TH', {
                                day: 'numeric',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          )}
                          {isApproved && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold">
                              ขึ้นจอแล้ว
                            </span>
                          )}
                          {isRejected && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-700/60 text-slate-300 text-[10px] font-bold">
                              ซ่อนออกจากจอแล้ว
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {!isApproved && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleApprove(row)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-[11px] font-black flex items-center gap-1 transition-colors"
                          >
                            {isBusy ? (
                              <Loader2 size={12} className="animate-spin" />
                            ) : (
                              <CheckCircle2 size={13} />
                            )}
                            {isRejected ? 'นำกลับขึ้นจอ' : 'อนุมัติขึ้นจอ'}
                          </button>
                        )}

                        {!isRejected && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRejectOrHide(row)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-red-900/60 disabled:opacity-40 text-slate-300 hover:text-red-200 border border-white/10 text-[11px] font-bold flex items-center gap-1 transition-colors"
                          >
                            {isApproved ? <EyeOff size={13} /> : <XCircle size={13} />}
                            {isApproved ? 'นำออกจากจอ' : 'ไม่อนุมัติ'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>
    </>
  );
}