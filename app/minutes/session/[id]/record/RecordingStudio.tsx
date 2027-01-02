'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/utils/supabase/client'; // ปรับ path ตามโปรเจกต์ของคุณ
import { saveAudioChunk, getAudioChunks, clearAudioChunks } from '@/lib/minutes/audio-backup';

type SessionMode = 'meeting' | 'interview' | 'classroom';

interface BookmarkItem {
    id?: string;
    timestamp_seconds: number;
    label: string;
}

interface RecordingStudioProps {
    sessionId: string;
    tenantId: string;
    title: string;
    mode: SessionMode;
}

// ปุ่ม Quick Bookmark แยกตามโหมดการใช้งาน
const QUICK_BOOKMARKS: Record<SessionMode, { label: string; color: string }[]> = {
    meeting: [
        { label: 'มติที่ประชุม', color: 'border-amber-400 text-amber-300 hover:bg-amber-400/10' },
        { label: 'ประเด็นสำคัญ', color: 'border-cyan-400 text-cyan-300 hover:bg-cyan-400/10' },
        { label: 'มอบหมายงาน', color: 'border-emerald-400 text-emerald-300 hover:bg-emerald-400/10' },
    ],
    interview: [
        { label: 'คำคม / Quote', color: 'border-amber-400 text-amber-300 hover:bg-amber-400/10' },
        { label: 'ประเด็นหลัก', color: 'border-cyan-400 text-cyan-300 hover:bg-cyan-400/10' },
        { label: 'ข้อมูลตัวเลข', color: 'border-emerald-400 text-emerald-300 hover:bg-emerald-400/10' },
    ],
    classroom: [
        { label: 'ออกสอบ!', color: 'border-amber-400 text-amber-300 hover:bg-amber-400/10' },
        { label: 'การบ้าน / งาน', color: 'border-emerald-400 text-emerald-300 hover:bg-emerald-400/10' },
        { label: 'สูตร / นิยาม', color: 'border-cyan-400 text-cyan-300 hover:bg-cyan-400/10' },
    ],
};

export default function RecordingStudio({ sessionId, tenantId, title, mode }: RecordingStudioProps) {
    const router = useRouter();
    const supabase = createClient();

    const [status, setStatus] = useState<'idle' | 'recording' | 'paused' | 'uploading'>('idle');
    const [seconds, setSeconds] = useState(0);
    const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([]);
    const [hasBackup, setHasBackup] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const audioCtxRef = useRef<AudioContext | null>(null);
    const animationRef = useRef<number | null>(null);
    const timerRef = useRef<NodeJS.Timeout | null>(null);

    // ตรวจสอบเมื่อเปิดหน้าว่ามีไฟล์เสียงค้างจากรอบก่อน (กรณีเน็ตหลุด/เด้ง) หรือไม่
    useEffect(() => {
        getAudioChunks(sessionId).then((chunks) => {
            if (chunks.length > 0) setHasBackup(true);
        });
        return () => {
            stopVisualizer();
            if (timerRef.current) clearInterval(timerRef.current);
        };
    }, [sessionId]);

    // แปลงวินาทีเป็น HH:MM:SS
    const formatTime = (totalSeconds: number) => {
        const hrs = Math.floor(totalSeconds / 3600);
        const mins = Math.floor((totalSeconds % 3600) / 60);
        const secs = totalSeconds % 60;
        return [hrs, mins, secs].map((v) => v.toString().padStart(2, '0')).join(':');
    };

    // วาดกราฟคลื่นเสียง Real-time
    const startVisualizer = (stream: MediaStream) => {
        const audioCtx = new AudioContext();
        const analyser = audioCtx.createAnalyser();
        const source = audioCtx.createMediaStreamSource(stream);
        analyser.fftSize = 256;
        source.connect(analyser);
        audioCtxRef.current = audioCtx;

        const bufferLength = analyser.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);

        const draw = () => {
            animationRef.current = requestAnimationFrame(draw);
            const canvas = canvasRef.current;
            if (!canvas) return;
            const ctx = canvas.getContext('2d');
            if (!ctx) return;

            analyser.getByteFrequencyData(dataArray);
            ctx.fillStyle = '#0B1120'; // พื้นหลัง Dark Navy
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            const barWidth = (canvas.width / bufferLength) * 2.2;
            let x = 0;
            for (let i = 0; i < bufferLength; i++) {
                const barHeight = (dataArray[i] / 255) * canvas.height;
                ctx.fillStyle = i % 2 === 0 ? '#2DD4BF' : '#F59E0B'; // สี Teal สลับ Amber
                ctx.fillRect(x, canvas.height - barHeight, barWidth, barHeight);
                x += barWidth + 2;
            }
        };
        draw();
    };

    const stopVisualizer = () => {
        if (animationRef.current) cancelAnimationFrame(animationRef.current);
        if (audioCtxRef.current) audioCtxRef.current.close();
    };

    // เริ่มอัดเสียง (พร้อมตั้ง timeslice 5,000ms เพื่อเซฟลง IndexedDB ทุก 5 วินาที)
    const startRecording = async () => {
        try {
            setErrorMsg(null);
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
                ? 'audio/webm;codecs=opus'
                : 'audio/mp4';

            const recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 64000 });
            mediaRecorderRef.current = recorder;

            recorder.ondataavailable = async (e) => {
                if (e.data && e.data.size > 0) {
                    await saveAudioChunk(sessionId, e.data);
                }
            };

            recorder.start(5000); // ตัดท่อนเซฟลงเครื่องทุก 5 วินาที
            startVisualizer(stream);
            setStatus('recording');
            setHasBackup(false);

            // อัปเดตสถานะบน Supabase
            await supabase.schema('minutes').from('sessions').update({ status: 'recording' }).eq('id', sessionId);

            timerRef.current = setInterval(() => {
                setSeconds((prev) => prev + 1);
            }, 1000);
        } catch (err) {
            setErrorMsg('ไม่สามารถเข้าถึงไมโครโฟนได้ กรุณาอนุญาตสิทธิ์การใช้งานไมโครโฟนบนเบราว์เซอร์');
        }
    };

    const togglePause = () => {
        const recorder = mediaRecorderRef.current;
        if (!recorder) return;

        if (status === 'recording') {
            recorder.pause();
            if (timerRef.current) clearInterval(timerRef.current);
            setStatus('paused');
        } else if (status === 'paused') {
            recorder.resume();
            timerRef.current = setInterval(() => setSeconds((prev) => prev + 1), 1000);
            setStatus('recording');
        }
    };

    // กดปุ่มปักหมุดเวลาสำคัญ (Quick Bookmark)
    const handleAddBookmark = async (label: string) => {
        const newBookmark: BookmarkItem = { timestamp_seconds: seconds, label };
        setBookmarks((prev) => [newBookmark, ...prev]);

        // บันทึกลง Supabase (หากเน็ตหลุดชั่วคราว หน้าจอยังจำค่าไว้ใน state ได้)
        await supabase.schema('minutes').from('session_bookmarks').insert({
            session_id: sessionId,
            timestamp_seconds: seconds,
            label,
        });
    };

    // จบการอัดเสียง -> รวมไฟล์จาก IndexedDB -> อัปโหลดขึ้น Supabase Storage
    const finishAndUpload = async () => {
        setStatus('uploading');
        if (timerRef.current) clearInterval(timerRef.current);
        stopVisualizer();

        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            await new Promise<void>((resolve) => {
                if (!mediaRecorderRef.current) return resolve();
                mediaRecorderRef.current.onstop = () => resolve();
                mediaRecorderRef.current.stop();
                mediaRecorderRef.current.stream.getTracks().forEach((t) => t.stop());
            });
        }

        try {
            const chunks = await getAudioChunks(sessionId);
            if (chunks.length === 0) throw new Error('ไม่พบข้อมูลเสียงที่บันทึกไว้');

            const finalBlob = new Blob(chunks, { type: 'audio/webm' });
            const filePath = `${tenantId}/${sessionId}.webm`;

            // 1. อัปโหลดไฟล์เสียงขึ้น Supabase Storage (Bucket: minutes-audio)
            const { error: uploadErr } = await supabase.storage
                .from('minutes-audio')
                .upload(filePath, finalBlob, { upsert: true, contentType: 'audio/webm' });

            if (uploadErr) throw uploadErr;

            // 2. อัปเดตตาราง sessions เพื่อเริ่มเข้าสู่ขั้นตอน AI Pipeline
            await supabase
                .schema('minutes')
                .from('sessions')
                .update({
                    audio_url: filePath,
                    duration_seconds: seconds,
                    status: 'transcribing',
                })
                .eq('id', sessionId);

            // 3. ล้างข้อมูลสำรองใน IndexedDB เมื่ออัปโหลดสำเร็จ 100%
            await clearAudioChunks(sessionId);

            // 4. พาไปหน้า Split-Screen Editor เพื่อรอผลสรุปจาก AI
            router.push(`/minutes/session/${sessionId}/editor`);
        } catch (err: any) {
            setErrorMsg(`อัปโหลดไม่สำเร็จ (${err.message}) — ไฟล์เสียงยังถูกสำรองไว้อย่างปลอดภัยในเครื่องของคุณ กดส่งใหม่เมื่อมีอินเทอร์เน็ต`);
            setStatus('idle');
            setHasBackup(true);
        }
    };

    return (
        <div className="min-h-screen bg-slate-950 text-white p-4 md:p-8">
            <div className="max-w-3xl mx-auto space-y-6">
                {/* Header */}
                {/* ปุ่มกลับหน้าแดชบอร์ด */}
                <div>
                    <Link
                        href="/minutes"
                        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-teal-400/50 text-slate-300 hover:text-white text-sm font-medium transition"
                    >
                        <ArrowLeft size={16} /> กลับหน้าแดชบอร์ด (SmartMinutes)
                    </Link>
                </div>
                <div className="border border-cyan-500/30 bg-slate-900/80 rounded-2xl p-6 shadow-lg">
                    <div className="flex items-center justify-between">
                        <div>
                            <span className="text-xs uppercase tracking-wider text-teal-400 font-semibold">
                                NiiVaa SmartMinutes • {mode.toUpperCase()} MODE
                            </span>
                            <h1 className="text-2xl font-bold mt-1 text-white">{title}</h1>
                        </div>
                        <div className="text-right">
                            <div className="text-3xl font-mono font-bold text-amber-400">{formatTime(seconds)}</div>
                            <span className="text-xs text-slate-400">สำรองลงเครื่องอัตโนมัติทุก 5 วินาที</span>
                        </div>
                    </div>
                </div>

                {/* แจ้งเตือนกู้คืนไฟล์เสียง (กรณีเน็ตหลุดหรือเบราว์เซอร์ปิดกะทันหัน) */}
                {hasBackup && status === 'idle' && (
                    <div className="border border-amber-400 bg-amber-950/40 rounded-xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
                        <p className="text-sm text-amber-200">
                            พบไฟล์เสียงที่บันทึกค้างไว้ในเครื่องจากรอบก่อนหน้า คุณต้องการอัปโหลดเพื่อสรุปผลเลยหรือไม่?
                        </p>
                        <button
                            onClick={finishAndUpload}
                            className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg text-sm shrink-0"
                        >
                            กู้คืนและส่งประมวลผล (Recover & Upload)
                        </button>
                    </div>
                )}

                {errorMsg && (
                    <div className="border border-red-500/50 bg-red-950/40 text-red-200 p-4 rounded-xl text-sm">
                        {errorMsg}
                    </div>
                )}

                {/* Waveform Visualizer */}
                <div className="border border-slate-800 bg-[#0B1120] rounded-2xl p-4">
                    <canvas ref={canvasRef} width={700} height={140} className="w-full h-36 rounded-lg" />
                </div>

                {/* ปุ่มควบคุมการอัดเสียง */}
                <div className="flex flex-wrap items-center justify-center gap-4">
                    {status === 'idle' && (
                        <button
                            onClick={startRecording}
                            className="px-8 py-4 bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold rounded-xl shadow-lg shadow-teal-500/20 text-lg"
                        >
                            เริ่มบันทึกเสียง (Start Recording)
                        </button>
                    )}

                    {(status === 'recording' || status === 'paused') && (
                        <>
                            <button
                                onClick={togglePause}
                                className="px-6 py-3 border border-amber-400 text-amber-300 hover:bg-amber-400/10 font-semibold rounded-xl"
                            >
                                {status === 'recording' ? 'พักชั่วคราว (Pause)' : 'บันทึกต่อ (Resume)'}
                            </button>
                            <button
                                onClick={finishAndUpload}
                                className="px-8 py-3 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-xl shadow-lg shadow-emerald-500/20"
                            >
                                จบและสรุปผลด้วย AI (Finish & Process)
                            </button>
                        </>
                    )}

                    {status === 'uploading' && (
                        <div className="text-cyan-300 font-semibold animate-pulse">
                            กำลังรวมไฟล์เสียงและอัปโหลดขึ้นระบบคลาวด์...
                        </div>
                    )}
                </div>

                {/* แถบปุ่ม Quick Bookmark */}
                {status === 'recording' && (
                    <div className="border border-slate-800 bg-slate-900/60 rounded-2xl p-5 space-y-3">
                        <h2 className="text-sm font-semibold text-slate-300">
                            ปักหมุดจุดสำคัญ (Quick Bookmark) — กดเพื่อให้ AI เน้นเป็นพิเศษ
                        </h2>
                        <div className="flex flex-wrap gap-3">
                            {QUICK_BOOKMARKS[mode].map((btn) => (
                                <button
                                    key={btn.label}
                                    onClick={() => handleAddBookmark(btn.label)}
                                    className={`px-4 py-2 border rounded-lg text-sm font-medium transition ${btn.color}`}
                                >
                                    + {btn.label}
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {/* รายการ Bookmark ที่ปักหมุดไว้ */}
                {bookmarks.length > 0 && (
                    <div className="border border-slate-800 bg-slate-900/40 rounded-2xl p-5">
                        <h3 className="text-sm font-semibold text-slate-400 mb-3">จุดที่ปักหมุดไว้ ({bookmarks.length})</h3>
                        <ul className="space-y-2 max-h-48 overflow-y-auto">
                            {bookmarks.map((bm, idx) => (
                                <li key={idx} className="flex items-center justify-between text-sm bg-slate-900 px-3 py-2 rounded-lg">
                                    <span className="text-amber-300 font-mono">{formatTime(bm.timestamp_seconds)}</span>
                                    <span className="text-white">{bm.label}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
            </div>
        </div>
    );
}