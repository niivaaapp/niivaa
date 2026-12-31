'use client';

import { useState, useRef } from 'react';
import Link from 'next/link';
import { createClient } from '@/utils/supabase/client'; // ปรับ path ตามโปรเจกต์ของคุณ
import {
  ArrowLeft,
  Sparkles,
  Save,
  Printer,
  Bookmark,
  FileText,
  Loader2,
  CheckCircle2,
  Image as ImageIcon,
} from 'lucide-react';

interface SessionData {
  id: string;
  tenant_id: string;
  title: string;
  mode: 'meeting' | 'interview' | 'classroom';
  status: string;
  audio_url: string | null;
  duration_seconds: number;
  created_at: string;
}

interface BookmarkItem {
  id: string;
  timestamp_seconds: number;
  label: string;
  note: string | null;
}

interface OutputData {
  raw_transcript: string | null;
  diarized_transcript: any[] | null;
  ai_structured_json: any | null;
  edited_json: any | null;
}

interface Props {
  session: SessionData;
  bookmarks: BookmarkItem[];
  initialOutput: OutputData | null;
  signedAudioUrl: string | null;
}

// โครงสร้างเริ่มต้นกรณีเพิ่งอัดเสียงเสร็จและยังไม่ได้รัน AI
const DEFAULT_MEETING_DOC = (title: string) => ({
  meeting_title: title,
  executive_summary: '',
  agendas: [
    { agenda_number: 1, topic: 'เรื่องที่ประธานแจ้งให้ที่ประชุมทราบ', discussion_points: [''], resolution: 'รับทราบ' },
    { agenda_number: 2, topic: 'เรื่องรับรองรายงานการประชุมครั้งที่แล้ว', discussion_points: [''], resolution: 'รับรอง' },
    { agenda_number: 3, topic: 'เรื่องสืบเนื่อง / เรื่องเสนอเพื่อทราบ', discussion_points: [''], resolution: 'รับทราบ' },
    { agenda_number: 4, topic: 'เรื่องเสนอเพื่อพิจารณา', discussion_points: [''], resolution: '' },
    { agenda_number: 5, topic: 'เรื่องอื่น ๆ', discussion_points: [''], resolution: '- ไม่มี -' },
  ],
});

export default function SessionEditorClient({
  session,
  bookmarks,
  initialOutput,
  signedAudioUrl,
}: Props) {
  const supabase = createClient();
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [docData, setDocData] = useState<any>(
    initialOutput?.edited_json ||
      initialOutput?.ai_structured_json ||
      DEFAULT_MEETING_DOC(session.title)
  );
  const [rawTranscript] = useState<string>(initialOutput?.raw_transcript || '');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [processingAI, setProcessingAI] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60).toString().padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  // คลิก Bookmark เพื่อกระโดดไปฟังเสียงตรงวินาทีนั้น
  const seekAudio = (seconds: number) => {
    if (audioRef.current) {
      audioRef.current.currentTime = seconds;
      audioRef.current.play();
    }
  };

  // บันทึกข้อมูลที่แก้ไขลงตาราง minutes.session_outputs
  const handleSave = async () => {
    setSaving(true);
    setSavedNotice(false);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      const { error } = await supabase
        .schema('minutes')
        .from('session_outputs')
        .upsert(
          {
            session_id: session.id,
            edited_json: docData,
            updated_by: user?.id,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'session_id' }
        );

      if (error) throw error;

      await supabase
        .schema('minutes')
        .from('sessions')
        .update({ status: 'completed' })
        .eq('id', session.id);

      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    } catch (err: any) {
      alert(`บันทึกไม่สำเร็จ: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  // ปุ่มสั่ง AI ถอดเสียงและสรุปผล (จะเรียก API Route ที่เราจะสร้างในขั้นถัดไป)
  const handleRunAI = async () => {
    setProcessingAI(true);
    setAiError(null);
    try {
      const res = await fetch('/api/minutes/process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: session.id }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'ยังไม่ได้สร้าง API Route /api/minutes/process');
      }

      const result = await res.json();
      if (result.structured) {
        setDocData(result.structured);
      }
      window.location.reload();
    } catch (err: any) {
      setAiError(err.message);
    } finally {
      setProcessingAI(false);
    }
  };

  // อัปเดตเนื้อหาในแต่ละวาระ
  const updateAgendaField = (idx: number, field: string, value: any) => {
    const updated = [...(docData.agendas || [])];
    updated[idx] = { ...updated[idx], [field]: value };
    setDocData({ ...docData, agendas: updated });
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col">
      {/* แถบเครื่องมือด้านบน (Top Toolbar) */}
      <header className="sticky top-0 z-20 bg-slate-900/95 backdrop-blur border-b border-white/10 px-4 py-3 print:hidden">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/minutes"
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
              title="กลับหน้าแดชบอร์ด"
            >
              <ArrowLeft size={18} />
            </Link>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                NiiVaa SmartMinutes • {session.mode.toUpperCase()}
              </span>
              <h1 className="text-base md:text-lg font-bold text-white line-clamp-1">
                {session.title}
              </h1>
            </div>
          </div>

          {/* ปุ่มคำสั่งหลัก */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleRunAI}
              disabled={processingAI || !session.audio_url}
              className="px-4 py-2 bg-gradient-to-r from-amber-500 to-teal-500 hover:opacity-90 disabled:opacity-40 text-slate-950 font-black rounded-xl text-xs md:text-sm flex items-center gap-1.5 transition"
            >
              {processingAI ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Sparkles size={16} />
              )}
              {processingAI ? 'กำลังประมวลผล AI...' : 'สรุปรายงานด้วย AI'}
            </button>

            <button
              onClick={handleSave}
              disabled={saving}
              className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white font-bold rounded-xl text-xs md:text-sm flex items-center gap-1.5 transition"
            >
              {savedNotice ? <CheckCircle2 size={16} /> : <Save size={16} />}
              {saving ? 'กำลังบันทึก...' : savedNotice ? 'บันทึกแล้ว' : 'บันทึก (Save)'}
            </button>

            <button
              onClick={() => window.print()}
              className="px-3.5 py-2 border border-slate-700 hover:border-slate-500 text-slate-200 rounded-xl text-xs md:text-sm flex items-center gap-1.5 transition"
            >
              <Printer size={16} /> พิมพ์ / PDF
            </button>

            <Link
              href={`/minutes/session/${session.id}/infographic`}
              className="px-3.5 py-2 border border-amber-500/40 text-amber-300 hover:bg-amber-500/10 rounded-xl text-xs md:text-sm flex items-center gap-1.5 transition"
            >
              <ImageIcon size={16} /> Infographic วาระ 4
            </Link>
          </div>
        </div>

        {/* เครื่องเล่นเสียง (Audio Player) */}
        {signedAudioUrl && (
          <div className="max-w-7xl mx-auto mt-3 pt-3 border-t border-white/5 flex items-center gap-3">
            <span className="text-xs text-slate-400 shrink-0">ไฟล์เสียงบันทึก:</span>
            <audio ref={audioRef} controls src={signedAudioUrl} className="w-full h-9" />
          </div>
        )}
      </header>

      {aiError && (
        <div className="max-w-7xl w-full mx-auto px-4 pt-4 print:hidden">
          <div className="p-3 rounded-xl bg-amber-950/60 border border-amber-500/40 text-amber-200 text-xs">
            ⚠️ {aiError}
          </div>
        </div>
      )}

      {/* พื้นที่ Split-Screen */}
      <main className="max-w-7xl w-full mx-auto flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 p-4 md:p-6">
        {/* ฝั่งซ้าย (35%): Bookmarks + Transcript */}
        <aside className="lg:col-span-4 space-y-5 print:hidden">
          {/* Quick Bookmarks */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-3">
            <h2 className="text-sm font-bold text-amber-400 flex items-center gap-2">
              <Bookmark size={16} /> จุดที่ปักหมุดไว้ ({bookmarks.length})
            </h2>
            {bookmarks.length === 0 ? (
              <p className="text-xs text-slate-500">ไม่มีการปักหมุดระหว่างอัดเสียง</p>
            ) : (
              <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                {bookmarks.map((bm) => (
                  <button
                    key={bm.id}
                    onClick={() => seekAudio(bm.timestamp_seconds)}
                    className="w-full flex items-center justify-between text-left px-3 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs transition"
                  >
                    <span className="font-mono text-teal-400">{formatTime(bm.timestamp_seconds)}</span>
                    <span className="text-slate-200 font-medium">{bm.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Raw Transcript */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-3">
            <h2 className="text-sm font-bold text-cyan-400 flex items-center gap-2">
              <FileText size={16} /> ข้อความถอดเสียง (Transcript)
            </h2>
            <div className="text-xs text-slate-300 leading-relaxed whitespace-pre-wrap max-h-[55vh] overflow-y-auto bg-slate-950/70 p-3 rounded-xl border border-slate-800">
              {rawTranscript || 'ยังไม่มีข้อความถอดเสียง กดปุ่ม "สรุปรายงานด้วย AI" ด้านบนเพื่อให้ระบบถอดเสียงจากไฟล์ที่บันทึกไว้'}
            </div>
          </div>
        </aside>

        {/* ฝั่งขวา (65%): Paper View Editor (กระดาษขาว ตัวอักษรดำ พร้อมพิมพ์) */}
        <section className="lg:col-span-8">
          <div className="bg-white text-slate-900 rounded-2xl shadow-2xl p-6 md:p-10 space-y-6 print:shadow-none print:p-0">
            {/* หัวรายงาน */}
            <div className="text-center border-b-2 border-slate-200 pb-4 space-y-2">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-widest print:hidden">
                Document Preview & Editor (Paper View)
              </p>
              <input
                type="text"
                value={docData.meeting_title || ''}
                onChange={(e) => setDocData({ ...docData, meeting_title: e.target.value })}
                className="w-full text-center text-xl md:text-2xl font-bold text-slate-900 border-b border-transparent hover:border-slate-300 focus:border-teal-600 outline-none py-1"
              />
            </div>

            {/* สรุปภาพรวม (Executive Summary) */}
            <div className="space-y-1.5">
              <label className="text-sm font-bold text-slate-800">สรุปสาระสำคัญ (Executive Summary)</label>
              <textarea
                rows={3}
                value={docData.executive_summary || ''}
                onChange={(e) => setDocData({ ...docData, executive_summary: e.target.value })}
                placeholder="สรุปภาพรวมการประชุม..."
                className="w-full p-3 text-sm text-slate-800 bg-slate-50 border border-slate-200 rounded-xl focus:border-teal-600 outline-none print:border-none print:bg-transparent print:p-0"
              />
            </div>

            {/* ระเบียบวาระ 5 วาระ */}
            <div className="space-y-6">
              {(docData.agendas || []).map((agenda: any, idx: number) => (
                <div key={idx} className="space-y-2 border-l-4 border-teal-600 pl-4">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 shrink-0">
                      ระเบียบวาระที่ {agenda.agenda_number}
                    </span>
                    <input
                      type="text"
                      value={agenda.topic || ''}
                      onChange={(e) => updateAgendaField(idx, 'topic', e.target.value)}
                      className="w-full font-bold text-slate-900 bg-transparent border-b border-slate-200 focus:border-teal-600 outline-none"
                    />
                  </div>

                  <textarea
                    rows={3}
                    value={(agenda.discussion_points || []).join('\n')}
                    onChange={(e) =>
                      updateAgendaField(idx, 'discussion_points', e.target.value.split('\n'))
                    }
                    placeholder="รายละเอียดการนำเสนอ / การอภิปราย..."
                    className="w-full p-2.5 text-sm text-slate-800 bg-slate-50 border border-slate-200 rounded-lg focus:border-teal-600 outline-none print:border-none print:bg-transparent print:p-0"
                  />

                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900 shrink-0">มติที่ประชุม:</span>
                    <input
                      type="text"
                      value={agenda.resolution || ''}
                      onChange={(e) => updateAgendaField(idx, 'resolution', e.target.value)}
                      placeholder="เช่น รับทราบ / เห็นชอบ..."
                      className="w-full text-sm font-semibold text-teal-800 bg-teal-50/60 px-2.5 py-1 rounded border border-teal-200 focus:border-teal-600 outline-none print:border-none print:bg-transparent"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}