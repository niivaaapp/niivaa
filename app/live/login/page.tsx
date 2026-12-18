'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  KeyRound, Loader2, Star, Delete, ArrowLeft,
  Home, LogOut, AlertCircle, X
} from 'lucide-react';

import { verifyStaffPasscode } from '@/app/actions/authActions';

const MIN_PIN_LENGTH = 4;
const MAX_PIN_LENGTH = 6;

const STAFF_STORAGE_KEYS = [
  'niivaa_staff_token',
  'niivaa_event_role',
  'niivaa_event_name',
];

function clearStaffStorage() {
  try {
    STAFF_STORAGE_KEYS.forEach((key) => localStorage.removeItem(key));
  } catch {
    // ข้ามกรณีเบราว์เซอร์จำกัดการเข้าถึง localStorage
  }
}

function resolveRoleRoute(role: string | undefined, eventId: string): string | null {
  switch ((role || '').toLowerCase()) {
    case 'admin':
      return `/events/event-dashboard/${eventId}`;
    case 'mc':
      return `/officialeventdashboard/mc-script?event_id=${eventId}`;
    case 'controller':
    case 'sm':
      return `/officialeventdashboard?event_id=${eventId}`;
    case 'registration':
      return `/eventdashboard/attendees?event_id=${eventId}`;
    default:
      return null;
  }
}

function StaffLoginGateContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const eventId = searchParams.get('event_id')?.trim() || '';

  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);

  // ย้อนกลับหน้าก่อนหน้า หรือไปหน้า EventHub หากไม่มีประวัติหน้าเดิม
  const handleGoBack = useCallback(() => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back();
    } else {
      router.replace('/eventhub');
    }
  }, [router]);

  // ล้างสิทธิ์ Staff เก่าที่อาจค้างอยู่ในเบราว์เซอร์แล้วออกไปหน้า EventHub
  const handleClearAndExit = useCallback(() => {
    clearStaffStorage();
    router.replace('/eventhub');
  }, [router]);

  // ส่งรหัส PIN ไปตรวจสอบที่ฝั่ง Server
  const handleSubmitPin = useCallback(
    async (rawPin: string) => {
      const finalPin = rawPin.trim();
      if (!eventId || isLoading) return;

      if (finalPin.length < MIN_PIN_LENGTH) {
        setError(`กรุณากรอกรหัส PIN อย่างน้อย ${MIN_PIN_LENGTH} หลัก`);
        return;
      }

      setIsLoading(true);
      setError('');

      try {
        const result = await verifyStaffPasscode(eventId, finalPin);

        if (!result?.success || !result?.token) {
          setError(result?.error || 'รหัส PIN ไม่ถูกต้อง หรือถูกระงับสิทธิ์');
          setPin('');
          setIsLoading(false);
          return;
        }

        // ตรวจสอบเส้นทางปลายทางให้ผ่านก่อนบันทึก Token
        const targetRoute = resolveRoleRoute(result.role, eventId);
        if (!targetRoute) {
          setError('ตำแหน่งของคุณยังไม่ได้รับอนุญาตให้เข้าหน้าควบคุม');
          setPin('');
          setIsLoading(false);
          return;
        }

        try {
          localStorage.setItem('niivaa_staff_token', result.token);
          if (result.role) localStorage.setItem('niivaa_event_role', result.role);
          if (result.name) localStorage.setItem('niivaa_event_name', result.name);
        } catch {
          setError('เบราว์เซอร์ไม่สามารถบันทึกสิทธิ์เข้าใช้งานได้ (โปรดปิดโหมดจำกัด Storage)');
          setIsLoading(false);
          return;
        }

        router.replace(targetRoute);
      } catch (err) {
        console.error('verifyStaffPasscode error:', err);
        setError('เกิดข้อผิดพลาดในการเชื่อมต่อระบบ กรุณาลองใหม่อีกครั้ง');
        setPin('');
        setIsLoading(false);
      }
    },
    [eventId, isLoading, router]
  );

  const handleKeyClick = useCallback(
    (digit: string) => {
      if (isLoading) return;
      setError('');
      setPin((prev) => (prev.length < MAX_PIN_LENGTH ? prev + digit : prev));
    },
    [isLoading]
  );

  const handleBackspace = useCallback(() => {
    if (isLoading) return;
    setError('');
    setPin((prev) => prev.slice(0, -1));
  }, [isLoading]);

  const handleClear = useCallback(() => {
    if (isLoading) return;
    setError('');
    setPin('');
  }, [isLoading]);

  // รองรับการกดคีย์บอร์ดจริงบน PC / Notebook
  useEffect(() => {
    if (!eventId) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (isLoading) return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        handleKeyClick(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        handleClear();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        handleSubmitPin(pin);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [eventId, isLoading, pin, handleKeyClick, handleBackspace, handleClear, handleSubmitPin]);

  // กรณีไม่พบ event_id — มีทางออกครบ ไม่ติดค้าง
  if (!eventId) {
    return (
      <div className="min-h-screen bg-[#020617] text-slate-100 p-6 font-sans flex items-center justify-center">
        <div className="w-full max-w-sm bg-[#0b1430] border border-cyan-500/30 rounded-2xl p-6 text-center space-y-4 shadow-2xl">
          <div className="w-12 h-12 mx-auto rounded-full bg-red-950/70 border border-red-500/40 flex items-center justify-center text-red-400">
            <AlertCircle size={24} />
          </div>
          <div>
            <h1 className="text-lg font-black text-white">ไม่พบรหัสงานอีเวนต์</h1>
            <p className="text-xs text-slate-400 mt-1">
              ลิงก์เข้าใช้งานทีมงานไม่สมบูรณ์ (ไม่มีพารามิเตอร์ event_id)
            </p>
          </div>
          <div className="flex flex-col gap-2 pt-2">
            <button
              type="button"
              onClick={handleGoBack}
              className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 border border-white/10 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
            >
              <ArrowLeft size={14} /> ย้อนกลับ
            </button>
            <Link
              href="/eventhub"
              className="w-full py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-colors"
            >
              <Home size={14} /> ไปหน้า EventHub
            </Link>
            <Link
              href="/"
              className="w-full py-2 text-slate-400 hover:text-cyan-300 text-xs font-bold transition-colors"
            >
              กลับหน้าแรก
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const slotCount = Math.max(MIN_PIN_LENGTH, pin.length);

  return (
    <div className="min-h-screen bg-[#020617] text-slate-100 p-4 sm:p-6 font-sans flex flex-col items-center justify-center relative overflow-hidden">
      {/* พื้นหลังแสงสีน้ำเงิน/ไซแอนแบบ CSS (ไม่พึ่งเว็บภายนอก) */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_15%,rgba(34,211,238,0.12),transparent_45%),radial-gradient(circle_at_80%_85%,rgba(20,184,166,0.10),transparent_45%)] pointer-events-none" />

      {/* แถบปุ่มออกจากหน้าด้านบน (กดออกได้ตลอดเวลา) */}
      <div className="w-full max-w-sm flex items-center justify-between gap-2 mb-5 z-10">
        <button
          type="button"
          onClick={handleGoBack}
          className="px-3 py-1.5 bg-[#0b1430]/90 hover:bg-slate-800 border border-white/15 rounded-xl text-xs font-bold text-slate-200 flex items-center gap-1.5 transition-colors"
        >
          <ArrowLeft size={14} className="text-cyan-400" /> ย้อนกลับ
        </button>

        <Link
          href="/"
          className="px-3 py-1.5 bg-[#0b1430]/90 hover:bg-slate-800 border border-white/15 rounded-xl text-xs font-bold text-slate-300 hover:text-white flex items-center gap-1.5 transition-colors"
        >
          <Home size={14} className="text-teal-400" /> หน้าแรก
        </Link>
      </div>

      <div className="w-full max-w-sm flex flex-col items-center z-10">
        {/* โลโก้ NiiVaa SmartEvent */}
        <div className="mb-6 h-10 flex items-center justify-center">
          {!logoFailed ? (
            <img
              src="/niivaasmartevent_logo.png"
              alt="NiiVaa SmartEvent"
              className="h-10 object-contain"
              onError={() => setLogoFailed(true)}
            />
          ) : (
            <span className="text-lg font-black tracking-wide text-cyan-400">
              NiiVaa <span className="text-white">SmartEvent</span>
            </span>
          )}
        </div>

        {/* กล่องใส่ PIN */}
        <div className="bg-[#0b1430]/95 border border-cyan-500/35 rounded-2xl p-6 sm:p-7 w-full shadow-[0_0_40px_rgba(34,211,238,0.12)] flex flex-col items-center">
          <div className="w-14 h-14 bg-[#020617] rounded-full flex items-center justify-center border border-cyan-400/40 mb-3 shadow-inner">
            <KeyRound className="text-cyan-400 w-7 h-7" />
          </div>

          <h2 className="text-xl font-black text-white tracking-wide">กรุณาใส่รหัส PIN</h2>
          <p className="text-xs text-slate-400 mt-1 mb-5 text-center">
            กรอกรหัสประจำตัว Staff 4–6 หลัก แล้วกดปุ่ม Go
          </p>

          {/* ช่องแสดงสถานะ PIN */}
          <div className="flex gap-3 mb-3 h-11 items-center justify-center">
            {isLoading ? (
              <Loader2 className="animate-spin text-cyan-400 w-8 h-8" />
            ) : (
              Array.from({ length: slotCount }).map((_, i) =>
                i < pin.length ? (
                  <Star
                    key={i}
                    className="text-cyan-400 w-7 h-7 fill-cyan-400 transition-transform"
                  />
                ) : (
                  <span
                    key={i}
                    className="w-6 h-1.5 rounded-full bg-slate-700"
                  />
                )
              )
            )}
          </div>

          {error && (
            <div className="w-full text-red-300 text-xs text-center border border-red-500/40 bg-red-950/70 px-3 py-2 rounded-xl mb-3 flex items-center justify-center gap-1.5">
              <AlertCircle size={14} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Numeric Keypad */}
          <div className="grid grid-cols-3 gap-2.5 w-full mt-2">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
              <button
                key={digit}
                type="button"
                disabled={isLoading || pin.length >= MAX_PIN_LENGTH}
                onClick={() => handleKeyClick(digit)}
                className="bg-[#020617] border border-white/15 hover:border-cyan-400/70 disabled:opacity-40 rounded-xl h-14 font-black text-2xl text-white flex items-center justify-center active:scale-95 transition-all outline-none focus:ring-2 ring-cyan-400/50"
              >
                {digit}
              </button>
            ))}

            <button
              type="button"
              disabled={isLoading || pin.length === 0}
              onClick={handleBackspace}
              aria-label="ลบตัวเลขล่าสุด"
              title="ลบ 1 ตัว"
              className="bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-white/10 text-slate-300 hover:text-white rounded-xl h-14 font-bold flex items-center justify-center active:scale-95 transition-all"
            >
              <Delete size={22} />
            </button>

            <button
              type="button"
              disabled={isLoading || pin.length >= MAX_PIN_LENGTH}
              onClick={() => handleKeyClick('0')}
              className="bg-[#020617] border border-white/15 hover:border-cyan-400/70 disabled:opacity-40 rounded-xl h-14 font-black text-2xl text-white flex items-center justify-center active:scale-95 transition-all outline-none focus:ring-2 ring-cyan-400/50"
            >
              0
            </button>

            <button
              type="button"
              disabled={isLoading || pin.length < MIN_PIN_LENGTH}
              onClick={() => handleSubmitPin(pin)}
              className="bg-gradient-to-r from-cyan-500 to-teal-500 hover:from-cyan-400 hover:to-teal-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 rounded-xl h-14 font-black text-lg flex items-center justify-center active:scale-95 transition-all"
            >
              {isLoading ? <Loader2 size={20} className="animate-spin" /> : 'Go'}
            </button>
          </div>

          {pin.length > 0 && !isLoading && (
            <button
              type="button"
              onClick={handleClear}
              className="mt-3 text-xs text-slate-400 hover:text-white flex items-center gap-1 transition-colors"
            >
              <X size={13} /> ล้างรหัสทั้งหมด
            </button>
          )}
        </div>

        {/* ทางออกเสริม กรณีเข้าผิดหน้า / ติดลูปสิทธิ์ Staff ค้าง */}
        <div className="w-full mt-4 flex flex-col gap-2">
          <button
            type="button"
            onClick={handleClearAndExit}
            className="w-full py-2.5 bg-[#0b1430]/80 hover:bg-slate-800 border border-white/10 hover:border-cyan-500/40 rounded-xl text-xs font-bold text-slate-300 hover:text-cyan-300 flex items-center justify-center gap-1.5 transition-colors"
          >
            <LogOut size={14} /> ล้างสิทธิ์ Staff ที่ค้าง & กลับหน้า EventHub
          </button>

          <p className="text-[11px] text-slate-400 text-center">
            หากคุณเป็นเจ้าของงานหรือแอดมิน สามารถกลับไปที่{' '}
            <Link href="/eventhub" className="text-cyan-400 hover:text-cyan-300 underline">
              หน้าเลือกงาน
            </Link>{' '}
            หรือล็อกอินด้วยบัญชีหลักอีกครั้ง
          </p>
        </div>

        <p className="text-slate-600 text-[10px] mt-6 uppercase tracking-widest">
          Powered by NiiVaa SmartEvent
        </p>
      </div>
    </div>
  );
}

export default function StaffLoginGate() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#020617] flex items-center justify-center text-cyan-400 font-bold">
          กำลังโหลดหน้ายืนยันตัวตน...
        </div>
      }
    >
      <StaffLoginGateContent />
    </Suspense>
  );
}