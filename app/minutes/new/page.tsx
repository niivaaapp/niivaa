'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/utils/supabase/client'; // ปรับ path ตามโปรเจกต์ของคุณ
import { Users, Mic, GraduationCap, ArrowLeft, Loader2 } from 'lucide-react';

type SessionMode = 'meeting' | 'interview' | 'classroom';

const MODES: { id: SessionMode; title: string; desc: string; icon: any }[] = [
  {
    id: 'meeting',
    title: 'การประชุม (Meeting)',
    desc: 'สรุปตามระเบียบวาระ 5 วาระราชการ แยกมติที่ประชุมและผู้รับผิดชอบ',
    icon: Users,
  },
  {
    id: 'interview',
    title: 'การสัมภาษณ์ (Interview)',
    desc: 'ถอดเสียงแบบถาม-ตอบ (Q&A) แยกผู้พูด พร้อมสกัดประโยคสำคัญ',
    icon: Mic,
  },
  {
    id: 'classroom',
    title: 'ห้องเรียน / บรรยาย (Classroom)',
    desc: 'สรุปชีทอ่านสอบ คำศัพท์ สูตรคำนวณ การบ้าน และจุดเน้นออกสอบ',
    icon: GraduationCap,
  },
];

export default function NewSessionPage() {
  const router = useRouter();
  const supabase = createClient();

  const [mode, setMode] = useState<SessionMode>('meeting');
  const [title, setTitle] = useState('');
  const [participants, setParticipants] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setErrorMsg('กรุณากรอกชื่อเรื่องการประชุมหรือหัวข้อที่ต้องการบันทึก');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('กรุณาเข้าสู่ระบบก่อนใช้งาน');

      // ดึง tenant_id ของผู้ใช้
      const { data: member, error: memErr } = await supabase
        .schema('minutes')
        .from('tenant_members')
        .select('tenant_id')
        .eq('user_id', user.id)
        .limit(1)
        .single();

      if (memErr || !member) throw new Error('ไม่พบข้อมูลหน่วยงาน กรุณากลับไปหน้าแดชบอร์ดก่อน');

      const participantsList = participants
        .split(/[\n,]/)
        .map((s) => s.trim())
        .filter(Boolean);

      const { data: session, error: sessErr } = await supabase
        .schema('minutes')
        .from('sessions')
        .insert({
          tenant_id: member.tenant_id,
          mode,
          title: title.trim(),
          audio_source: 'mic',
          status: 'draft',
          context_metadata: { participants: participantsList },
          created_by: user.id,
        })
        .select('id')
        .single();

      if (sessErr || !session) throw sessErr || new Error('ไม่สามารถสร้างเซสชันได้');

      // พาเข้าสู่หน้า Recording Studio ทันที
      router.push(`/minutes/session/${session.id}/record`);
    } catch (err: any) {
      setErrorMsg(err.message || 'เกิดข้อผิดพลาดในการสร้างรายการ');
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white p-4 md:p-8">
      <div className="max-w-3xl mx-auto space-y-6">
        <Link href="/minutes" className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white transition">
          <ArrowLeft size={16} /> กลับหน้าแดชบอร์ด
        </Link>

        <div>
          <h1 className="text-2xl md:text-3xl font-black">เริ่มบันทึกเสียงใหม่ (New Session)</h1>
          <p className="text-sm text-slate-400 mt-1">เลือกรูปแบบงานเพื่อให้ AI จัดโครงสร้างเอกสารได้ตรงตามความต้องการ</p>
        </div>

        <form onSubmit={handleCreate} className="space-y-6">
          {/* เลือก 3 โหมด */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {MODES.map((m) => {
              const Icon = m.icon;
              const isSelected = mode === m.id;
              return (
                <button
                  type="button"
                  key={m.id}
                  onClick={() => setMode(m.id)}
                  className={`p-5 rounded-2xl border text-left transition-all space-y-2 ${
                    isSelected
                      ? 'border-amber-400 bg-amber-500/10 shadow-lg shadow-amber-500/10'
                      : 'border-slate-800 bg-slate-900/60 hover:border-slate-600'
                  }`}
                >
                  <Icon size={22} className={isSelected ? 'text-amber-400' : 'text-slate-400'} />
                  <div className="font-bold text-sm text-white">{m.title}</div>
                  <p className="text-xs text-slate-400 leading-relaxed">{m.desc}</p>
                </button>
              );
            })}
          </div>

          {/* ชื่อเรื่อง */}
          <div className="space-y-2">
            <label className="block text-sm font-semibold text-slate-200">
              ชื่อเรื่อง / หัวข้อ (Title) <span className="text-red-400">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                mode === 'meeting'
                  ? 'เช่น การประชุมคณะกรรมการสถานศึกษา ครั้งที่ 1/2570'
                  : mode === 'interview'
                  ? 'เช่น สัมภาษณ์ผู้บริหารเรื่องแผนพัฒนาท้องถิ่น'
                  : 'เช่น วิชาฟิสิกส์ ม.5 เรื่องคลื่นและเสียง'
              }
              className="w-full px-4 py-3 bg-slate-900 border border-slate-700 focus:border-teal-400 rounded-xl text-white outline-none"
            />
          </div>

          {/* รายชื่อผู้เข้าร่วม / คำศัพท์เฉพาะ */}
          <div className="space-y-2">
            <label className="block text-sm font-semibold text-slate-200">
              รายชื่อผู้เข้าประชุม / ผู้พูด / คำศัพท์เฉพาะ (ไม่บังคับ — ช่วยให้ AI สะกดชื่อแม่นยำขึ้น)
            </label>
            <textarea
              rows={3}
              value={participants}
              onChange={(e) => setParticipants(e.target.value)}
              placeholder="คั่นด้วยลูกน้ำ (,) หรือขึ้นบรรทัดใหม่ เช่น ผอ.สมชาย ใจดี, นางสาวพนมพร, สพม.สุรินทร์"
              className="w-full px-4 py-3 bg-slate-900 border border-slate-700 focus:border-teal-400 rounded-xl text-white outline-none text-sm"
            />
          </div>

          {errorMsg && (
            <div className="p-4 bg-red-950/50 border border-red-500/40 text-red-200 rounded-xl text-sm">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-4 bg-gradient-to-r from-amber-500 to-teal-500 hover:opacity-90 disabled:opacity-50 text-slate-950 font-black rounded-xl text-base flex items-center justify-center gap-2 transition"
          >
            {submitting ? (
              <>
                <Loader2 size={20} className="animate-spin" /> กำลังเตรียมห้องบันทึกเสียง...
              </>
            ) : (
              'เข้าสู่ห้องบันทึกเสียง (Open Recording Studio)'
            )}
          </button>
        </form>
      </div>
    </div>
  );
}