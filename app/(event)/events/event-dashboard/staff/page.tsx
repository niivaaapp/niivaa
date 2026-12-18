'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import RouteGuard from '@/components/RouteGuard';
import { supabase } from '@/lib/supabase';
import {
  UserPlus, Trash2, ShieldCheck, KeyRound, Copy, CheckCircle2,
  Power, LayoutGrid, SlidersHorizontal, Eye, EyeOff,
  Clock, CalendarDays, X, Loader2
} from 'lucide-react';

interface StaffMember {
  id: string;
  event_id: string;
  display_name: string;
  event_role: string;
  passcode: string;
  is_active: boolean;
  created_at?: string;
  expires_at?: string | null;
}

type ExpiryPreset = '24h' | '3d' | '7d' | 'custom' | 'never';

const EXPIRY_PRESETS: { value: ExpiryPreset; label: string }[] = [
  { value: '24h', label: '24 ชม.' },
  { value: '3d', label: '3 วัน' },
  { value: '7d', label: '7 วัน' },
  { value: 'custom', label: 'กำหนดเอง' },
  { value: 'never', label: 'ไม่หมดอายุ' },
];

// แปลง ISO (UTC) -> รูปแบบ <input type="datetime-local"> ตามเวลาท้องถิ่นเครื่องผู้ใช้
function toLocalDateTimeInput(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// ค่าเริ่มต้นเมื่อเลือก "กำหนดเอง": อีก 7 วัน เวลา 23:59 น.
function getDefaultCustomExpiry(): string {
  const d = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  d.setHours(23, 59, 0, 0);
  return toLocalDateTimeInput(d.toISOString());
}

// แปลงตัวเลือก -> ISO string (UTC) สำหรับคอลัมน์ timestamptz หรือ null (ไม่หมดอายุ)
function resolveExpiryIso(
  preset: ExpiryPreset,
  customLocalValue: string
): { value: string | null; error?: string } {
  if (preset === 'never') return { value: null };

  const now = Date.now();
  if (preset === '24h') return { value: new Date(now + 24 * 60 * 60 * 1000).toISOString() };
  if (preset === '3d') return { value: new Date(now + 3 * 24 * 60 * 60 * 1000).toISOString() };
  if (preset === '7d') return { value: new Date(now + 7 * 24 * 60 * 60 * 1000).toISOString() };

  if (!customLocalValue.trim()) {
    return { value: null, error: 'กรุณาเลือกวันและเวลาหมดอายุ' };
  }
  const parsed = new Date(customLocalValue);
  if (Number.isNaN(parsed.getTime())) {
    return { value: null, error: 'รูปแบบวันและเวลาไม่ถูกต้อง' };
  }
  if (parsed.getTime() <= now) {
    return { value: null, error: 'วันและเวลาหมดอายุต้องอยู่ในอนาคต' };
  }
  return { value: parsed.toISOString() };
}

// ข้อความตัวอย่างใต้ปุ่มเลือกอายุ PIN
function formatExpiryPreview(preset: ExpiryPreset, customLocalValue: string): string {
  if (preset === 'never') {
    return 'ใช้งานได้ต่อเนื่องจนกว่าจะกดระงับสิทธิ์หรือลบรายชื่อออก';
  }
  if (preset === 'custom') {
    if (!customLocalValue.trim()) return 'กรุณาเลือกวันและเวลาหมดอายุ';
    const d = new Date(customLocalValue);
    if (Number.isNaN(d.getTime())) return 'รูปแบบวันและเวลาไม่ถูกต้อง';
    return `จะหมดอายุวันที่ ${d.toLocaleString('th-TH', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })} น.`;
  }
  const days = preset === '24h' ? 1 : preset === '3d' ? 3 : 7;
  const target = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return `จะหมดอายุประมาณ ${target.toLocaleString('th-TH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })} น.`;
}

// สร้างข้อความและสีป้ายสถานะวันหมดอายุบนการ์ดรายชื่อ
function getExpiryStatus(iso?: string | null) {
  if (!iso) {
    return {
      kind: 'never' as const,
      label: 'ไม่หมดอายุ',
      formatted: 'ใช้งานได้จนกว่าจะปิดสิทธิ์',
      className: 'bg-teal-500/15 text-teal-300 border-teal-500/35',
    };
  }

  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return {
      kind: 'never' as const,
      label: 'ไม่หมดอายุ',
      formatted: '-',
      className: 'bg-slate-800 text-slate-300 border-white/15',
    };
  }

  const formatted = d.toLocaleString('th-TH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const diffMs = d.getTime() - Date.now();
  if (diffMs <= 0) {
    return {
      kind: 'expired' as const,
      label: 'หมดอายุแล้ว',
      formatted: `หมดอายุ ${formatted} น.`,
      className: 'bg-red-950/70 text-red-300 border-red-500/40',
    };
  }
  if (diffMs <= 24 * 60 * 60 * 1000) {
    const hoursLeft = Math.max(1, Math.ceil(diffMs / (60 * 60 * 1000)));
    return {
      kind: 'soon' as const,
      label: `เหลือ ~${hoursLeft} ชม.`,
      formatted: `หมดอายุ ${formatted} น.`,
      className: 'bg-amber-950/60 text-amber-300 border-amber-500/40',
    };
  }

  const daysLeft = Math.ceil(diffMs / (24 * 60 * 60 * 1000));
  return {
    kind: 'active' as const,
    label: `เหลือ ${daysLeft} วัน`,
    formatted: `หมดอายุ ${formatted} น.`,
    className: 'bg-emerald-950/50 text-emerald-300 border-emerald-500/35',
  };
}

function getRoleName(role: string) {
  switch (role) {
    case 'admin':
      return {
        label: 'ผู้จัดการงาน (Admin)',
        color: 'bg-amber-950/60 text-amber-300 border-amber-500/45',
      };
    case 'controller':
      return {
        label: 'ควบคุมสื่อ (Controller)',
        color: 'bg-sky-950/60 text-sky-300 border-sky-500/45',
      };
    case 'mc':
      return {
        label: 'พิธีกร (MC)',
        color: 'bg-cyan-950/60 text-cyan-300 border-cyan-500/45',
      };
    case 'registration':
      return {
        label: 'จุดลงทะเบียน',
        color: 'bg-emerald-950/60 text-emerald-300 border-emerald-500/45',
      };
    default:
      return {
        label: role,
        color: 'bg-slate-800 text-slate-300 border-white/15',
      };
  }
}

function createRandomPin(digits: 4 | 6 = 4): string {
  const min = digits === 6 ? 100000 : 1000;
  const range = digits === 6 ? 900000 : 9000;
  return String(Math.floor(min + Math.random() * range));
}

function StaffManagementContent() {
  const searchParams = useSearchParams();
  const eventId = searchParams.get('event_id')?.trim() || '';

  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [visiblePins, setVisiblePins] = useState<string[]>([]);

  // Form State (เพิ่มทีมงานใหม่)
  const [form, setForm] = useState({ display_name: '', event_role: 'mc', passcode: '' });
  const [expiryPreset, setExpiryPreset] = useState<ExpiryPreset>('7d');
  const [customExpiry, setCustomExpiry] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Modal State (เปลี่ยน/ต่ออายุ PIN รายบุคคล)
  const [editingExpiryStaff, setEditingExpiryStaff] = useState<StaffMember | null>(null);
  const [editExpiryPreset, setEditExpiryPreset] = useState<ExpiryPreset>('7d');
  const [editCustomExpiry, setEditCustomExpiry] = useState<string>('');
  const [isSavingExpiry, setIsSavingExpiry] = useState(false);

  const fetchStaff = useCallback(async () => {
    if (!eventId) {
      setIsLoading(false);
      return;
    }
    setFetchError('');
    try {
      const { data, error } = await supabase
        .from('event_staff')
        .select('*')
        .eq('event_id', eventId)
        .order('created_at', { ascending: true });

      if (error) throw error;
      setStaffList((data || []) as StaffMember[]);
    } catch (err: any) {
      console.error('fetchStaff error:', err);
      setFetchError(err?.message || 'ไม่สามารถโหลดรายชื่อทีมงานได้');
    } finally {
      setIsLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    fetchStaff();
  }, [fetchStaff]);

  // รองรับกดปุ่ม Escape เพื่อปิด Modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (editingExpiryStaff) setEditingExpiryStaff(null);
        else if (isModalOpen) setIsModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editingExpiryStaff, isModalOpen]);

  const openAddModal = () => {
    setForm({ display_name: '', event_role: 'mc', passcode: createRandomPin(4) });
    setExpiryPreset('7d');
    setCustomExpiry('');
    setIsModalOpen(true);
  };

  const generatePin = (digits: 4 | 6 = 4) => {
    setForm((prev) => ({ ...prev, passcode: createRandomPin(digits) }));
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventId || isSubmitting) return;

    const cleanName = form.display_name.trim();
    const cleanPin = form.passcode.trim();

    if (!cleanName) {
      alert('กรุณากรอกชื่อทีมงาน / นามแฝง');
      return;
    }
    if (!/^\d{4,6}$/.test(cleanPin)) {
      alert('รหัส PIN ต้องเป็นตัวเลข 4–6 หลักครับ');
      return;
    }

    const { value: expiresAtIso, error: expiryError } = resolveExpiryIso(
      expiryPreset,
      customExpiry
    );
    if (expiryError) {
      alert(expiryError);
      return;
    }

    setIsSubmitting(true);
    try {
      const { data: existing, error: checkErr } = await supabase
        .from('event_staff')
        .select('id')
        .eq('event_id', eventId)
        .eq('passcode', cleanPin)
        .maybeSingle();

      if (checkErr) throw checkErr;
      if (existing) {
        alert('รหัส PIN นี้มีคนใช้แล้วในงานนี้ กรุณาเปลี่ยนใหม่ครับ');
        return;
      }

      const { error: insertErr } = await supabase.from('event_staff').insert([
        {
          event_id: eventId,
          display_name: cleanName,
          event_role: form.event_role,
          passcode: cleanPin,
          is_active: true,
          expires_at: expiresAtIso,
        },
      ]);

      if (insertErr) throw insertErr;

      setIsModalOpen(false);
      setForm({ display_name: '', event_role: 'mc', passcode: '' });
      setExpiryPreset('7d');
      setCustomExpiry('');
      await fetchStaff();
    } catch (err: any) {
      console.error('handleAddStaff error:', err);
      alert(`เกิดข้อผิดพลาดในการบันทึกข้อมูล: ${err?.message || ''}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const openEditExpiryModal = (staff: StaffMember) => {
    setEditingExpiryStaff(staff);
    if (!staff.expires_at) {
      setEditExpiryPreset('never');
      setEditCustomExpiry(getDefaultCustomExpiry());
    } else {
      setEditExpiryPreset('custom');
      setEditCustomExpiry(toLocalDateTimeInput(staff.expires_at));
    }
  };

  const handleSaveEditedExpiry = async () => {
    if (!editingExpiryStaff || !eventId || isSavingExpiry) return;

    const { value: expiresAtIso, error: expiryError } = resolveExpiryIso(
      editExpiryPreset,
      editCustomExpiry
    );
    if (expiryError) {
      alert(expiryError);
      return;
    }

    setIsSavingExpiry(true);
    try {
      const { error: updateErr } = await supabase
        .from('event_staff')
        .update({ expires_at: expiresAtIso })
        .eq('id', editingExpiryStaff.id)
        .eq('event_id', eventId);

      if (updateErr) throw updateErr;

      setStaffList((prev) =>
        prev.map((row) =>
          row.id === editingExpiryStaff.id ? { ...row, expires_at: expiresAtIso } : row
        )
      );
      setEditingExpiryStaff(null);
    } catch (err: any) {
      console.error('handleSaveEditedExpiry error:', err);
      alert(`บันทึกวันหมดอายุไม่สำเร็จ: ${err?.message || ''}`);
    } finally {
      setIsSavingExpiry(false);
    }
  };

  const toggleStatus = async (staff: StaffMember) => {
    try {
      const { error } = await supabase
        .from('event_staff')
        .update({ is_active: !staff.is_active })
        .eq('id', staff.id)
        .eq('event_id', eventId);
      if (error) throw error;
      await fetchStaff();
    } catch (err: any) {
      alert(`เปลี่ยนสถานะไม่สำเร็จ: ${err?.message || ''}`);
    }
  };

  const deleteStaff = async (id: string, name: string) => {
    if (!confirm(`คุณแน่ใจหรือไม่ที่จะลบสิทธิ์ของ "${name}" อย่างถาวร?`)) return;
    try {
      const { error } = await supabase
        .from('event_staff')
        .delete()
        .eq('id', id)
        .eq('event_id', eventId);
      if (error) throw error;
      setVisiblePins((prev) => prev.filter((p) => p !== id));
      await fetchStaff();
    } catch (err: any) {
      alert(`ลบรายชื่อไม่สำเร็จ: ${err?.message || ''}`);
    }
  };

  const copyToClipboard = async (id: string, pin: string) => {
    try {
      await navigator.clipboard.writeText(pin);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      alert('ไม่สามารถคัดลอกอัตโนมัติได้ กรุณากดเปิดตาเพื่อดูรหัส PIN');
    }
  };

  const toggleSinglePinVisibility = (id: string) => {
    setVisiblePins((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]));
  };

  const isAllVisible = staffList.length > 0 && visiblePins.length === staffList.length;
  const toggleAllPins = () => {
    if (isAllVisible) {
      setVisiblePins([]);
    } else {
      setVisiblePins(staffList.map((s) => s.id));
    }
  };

  if (!eventId) {
    return (
      <div className="min-h-screen bg-[#020617] text-white flex flex-col items-center justify-center gap-3 p-6">
        <p className="text-sm font-bold text-slate-300">ไม่พบรหัสงานอีเวนต์</p>
        <Link
          href="/eventhub"
          className="px-4 py-2 bg-teal-600 hover:bg-teal-500 rounded-xl text-xs font-bold text-white"
        >
          กลับหน้า EventHub
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#020617] text-slate-100 p-4 sm:p-6 font-sans">
      <div className="max-w-5xl mx-auto">
        {/* Top Navigation */}
        <div className="flex flex-wrap gap-2 mb-5">
          <Link
            href={`/events/event-dashboard/${eventId}`}
            className="bg-[#0b1430] hover:bg-slate-800 border border-white/10 text-slate-300 hover:text-white px-4 py-2.5 rounded-xl font-bold flex items-center gap-2 transition-colors text-xs sm:text-sm"
          >
            <LayoutGrid size={16} className="text-cyan-400" /> หน้าศูนย์กลาง (Dashboard)
          </Link>
          <Link
            href={`/eventdashboard/showtime/controller?event_id=${eventId}`}
            className="bg-[#0b1430] hover:bg-slate-800 border border-white/10 text-slate-300 hover:text-white px-4 py-2.5 rounded-xl font-bold flex items-center gap-2 transition-colors text-xs sm:text-sm"
          >
            <SlidersHorizontal size={16} className="text-teal-400" /> แผงควบคุม (Controller)
          </Link>
        </div>

        {/* Header */}
        <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-4 bg-[#0b1430] p-5 sm:p-6 rounded-3xl border border-cyan-500/25 shadow-xl mb-6">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 sm:w-14 sm:h-14 bg-[#020617] rounded-2xl flex items-center justify-center border border-cyan-400/40 shrink-0">
              <ShieldCheck className="text-cyan-400 w-7 h-7 sm:w-8 sm:h-8" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-cyan-400 tracking-wide">
                จัดการสิทธิ์ทีมงาน (Staff Management)
              </h1>
              <p className="text-slate-400 text-xs sm:text-sm font-bold mt-1">
                กำหนดบทบาท สร้างรหัส PIN และตั้งวันหมดอายุสิทธิ์เข้างาน
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleAllPins}
              disabled={staffList.length === 0}
              className="bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-white/10 text-slate-200 px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all flex items-center gap-2"
              title={isAllVisible ? 'ซ่อนรหัสทั้งหมด' : 'แสดงรหัสทั้งหมด'}
            >
              {isAllVisible ? <EyeOff size={18} /> : <Eye size={18} />}
              <span>{isAllVisible ? 'ซ่อน PIN ทั้งหมด' : 'แสดง PIN ทั้งหมด'}</span>
            </button>
            <button
              type="button"
              onClick={openAddModal}
              className="bg-teal-600 hover:bg-teal-500 text-white px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all flex items-center gap-2 border border-cyan-400/40 shadow-[0_0_15px_rgba(34,211,238,0.2)]"
            >
              <UserPlus size={18} /> เพิ่มทีมงาน
            </button>
          </div>
        </div>

        {/* Fetch Error */}
        {fetchError && (
          <div className="mb-5 p-4 rounded-2xl bg-red-950/60 border border-red-500/40 text-red-200 text-xs sm:text-sm font-bold">
            โหลดรายชื่อทีมงานไม่สำเร็จ: {fetchError}
          </div>
        )}

        {/* Staff List */}
        {isLoading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-cyan-400">
            <Loader2 size={28} className="animate-spin" />
            <span className="text-sm font-bold">กำลังโหลดรายชื่อทีมงาน...</span>
          </div>
        ) : staffList.length === 0 ? (
          <div className="py-16 bg-[#0b1430]/60 border border-dashed border-white/15 rounded-3xl flex flex-col items-center justify-center gap-3 text-center px-4">
            <ShieldCheck size={36} className="text-slate-600" />
            <p className="text-sm font-bold text-slate-300">ยังไม่มีรายชื่อทีมงานในงานนี้</p>
            <button
              type="button"
              onClick={openAddModal}
              className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
            >
              <UserPlus size={15} /> เพิ่มทีมงานคนแรก
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {staffList.map((staff) => {
              const roleInfo = getRoleName(staff.event_role);
              const isPinVisible = visiblePins.includes(staff.id);
              const exp = getExpiryStatus(staff.expires_at);
              const isDisabledCard = !staff.is_active || exp.kind === 'expired';
              const pinText = staff.passcode || '';

              return (
                <div
                  key={staff.id}
                  className={`bg-[#0b1430] border rounded-2xl p-5 transition-all flex flex-col ${
                    isDisabledCard
                      ? 'border-red-500/35 opacity-70'
                      : 'border-cyan-500/20 hover:border-cyan-400/45'
                  }`}
                >
                  <div className="flex justify-between items-start gap-2 mb-4">
                    <div className="min-w-0">
                      <h2 className="text-lg font-black text-white truncate">
                        {staff.display_name}
                      </h2>
                      <span
                        className={`inline-block px-2.5 py-0.5 mt-1.5 rounded-lg text-[10px] font-black tracking-wide uppercase border ${roleInfo.color}`}
                      >
                        {roleInfo.label}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleStatus(staff)}
                      title={staff.is_active ? 'ระงับสิทธิ์ชั่วคราว' : 'เปิดใช้งานสิทธิ์'}
                      className={`p-2 rounded-xl transition-colors shrink-0 ${
                        staff.is_active
                          ? 'bg-emerald-950 text-emerald-400 hover:bg-red-950 hover:text-red-400 border border-emerald-500/30'
                          : 'bg-red-950 text-red-400 hover:bg-emerald-950 hover:text-emerald-400 border border-red-500/30'
                      }`}
                    >
                      <Power size={18} />
                    </button>
                  </div>

                  {/* PIN Box */}
                  <div className="bg-[#020617] border border-white/10 rounded-xl p-3 flex justify-between items-center">
                    <div className="flex items-center gap-2 min-w-0">
                      <KeyRound size={16} className="text-slate-400 shrink-0" />
                      <span className="text-slate-400 text-xs font-bold">PIN:</span>
                      <span className="text-xl font-black text-white tracking-widest font-mono">
                        {isPinVisible ? pinText : '•'.repeat(Math.max(4, pinText.length))}
                      </span>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleSinglePinVisibility(staff.id)}
                        className="text-slate-400 hover:text-cyan-400 p-1.5 bg-slate-900 rounded-lg transition-colors"
                        title={isPinVisible ? 'ซ่อนรหัส' : 'แสดงรหัส'}
                      >
                        {isPinVisible ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(staff.id, pinText)}
                        className="text-slate-400 hover:text-cyan-400 p-1.5 bg-slate-900 rounded-lg transition-colors"
                        title="คัดลอกรหัส PIN"
                      >
                        {copiedId === staff.id ? (
                          <CheckCircle2 size={16} className="text-emerald-400" />
                        ) : (
                          <Copy size={16} />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* สถานะอายุการใช้งาน PIN */}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold ${exp.className}`}
                        title={exp.formatted}
                      >
                        <CalendarDays size={11} />
                        {exp.label}
                      </span>
                      {!staff.is_active && (
                        <span className="px-2 py-0.5 rounded-md bg-red-950/70 text-red-300 border border-red-500/40 text-[10px] font-bold">
                          ระงับสิทธิ์อยู่
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => openEditExpiryModal(staff)}
                      className="text-[11px] font-bold text-cyan-400 hover:text-cyan-300 underline underline-offset-2 shrink-0"
                    >
                      เปลี่ยน/ต่ออายุ
                    </button>
                  </div>
                  {staff.expires_at && (
                    <p className="text-[10px] text-slate-400 mt-1">{exp.formatted}</p>
                  )}

                  {/* Footer */}
                  <div className="mt-auto pt-4 border-t border-white/10 flex justify-end mt-4">
                    <button
                      type="button"
                      onClick={() => deleteStaff(staff.id, staff.display_name)}
                      className="text-slate-400 hover:text-red-400 flex items-center gap-1 text-xs font-bold transition-colors"
                    >
                      <Trash2 size={14} /> ลบออกจากงาน
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ================= MODAL: เพิ่มทีมงานใหม่ ================= */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className="bg-[#0b1430] border border-cyan-500/40 rounded-3xl shadow-2xl w-full max-w-md overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-white/10 bg-[#020617] flex items-center justify-between">
              <h2 className="text-lg font-black text-cyan-400 flex items-center gap-2">
                <UserPlus size={20} /> เพิ่มทีมงานเข้าสู่ระบบ
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddStaff} className="p-6 flex flex-col gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  ชื่อทีมงาน / นามแฝง <span className="text-red-400">*</span>
                </label>
                <input
                  required
                  type="text"
                  value={form.display_name}
                  onChange={(e) => setForm({ ...form, display_name: e.target.value })}
                  placeholder="เช่น MC สมชาย หรือ ผู้ช่วยจัดคิว"
                  className="w-full bg-[#020617] border border-white/15 rounded-xl p-3 text-sm text-white outline-none focus:border-cyan-400"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  หน้าที่ความรับผิดชอบ (Role) <span className="text-red-400">*</span>
                </label>
                <select
                  value={form.event_role}
                  onChange={(e) => setForm({ ...form, event_role: e.target.value })}
                  className="w-full bg-[#020617] border border-white/15 rounded-xl p-3 text-sm text-white outline-none focus:border-cyan-400"
                >
                  <option value="mc">🎙️ พิธีกร (MC) - อ่านสคริปต์และคุมรูปภาพสไลด์</option>
                  <option value="controller">🎛️ ควบคุมเวที (Controller) - คุมสคริปต์/เกม/สื่อ</option>
                  <option value="admin">👑 ผู้จัดการงาน (Admin) - เข้าได้ทุกหน้า</option>
                  <option value="registration">📝 จุดลงทะเบียน (Registration)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  รหัส PIN 4–6 หลัก (ตัวเลขเท่านั้น) <span className="text-red-400">*</span>
                </label>
                <div className="flex gap-2">
                  <input
                    required
                    type="text"
                    inputMode="numeric"
                    value={form.passcode}
                    onChange={(e) => {
                      const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 6);
                      setForm({ ...form, passcode: digitsOnly });
                    }}
                    minLength={4}
                    maxLength={6}
                    placeholder="เช่น 1234"
                    className="flex-1 bg-[#020617] border border-white/15 rounded-xl p-3 text-white font-black font-mono text-xl tracking-widest text-center outline-none focus:border-cyan-400"
                  />
                  <div className="flex flex-col gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => generatePin(4)}
                      className="bg-slate-800 hover:bg-slate-700 text-cyan-300 px-3 py-1 rounded-lg font-bold text-[11px] border border-white/10 transition-colors"
                    >
                      สุ่ม 4 หลัก
                    </button>
                    <button
                      type="button"
                      onClick={() => generatePin(6)}
                      className="bg-slate-800 hover:bg-slate-700 text-amber-300 px-3 py-1 rounded-lg font-bold text-[11px] border border-white/10 transition-colors"
                    >
                      สุ่ม 6 หลัก
                    </button>
                  </div>
                </div>
                {form.event_role === 'admin' && form.passcode.length < 6 && (
                  <p className="text-[10px] text-amber-300 mt-1">
                    แนะนำใช้รหัส 6 หลักสำหรับตำแหน่งผู้จัดการงาน (Admin)
                  </p>
                )}
              </div>

              {/* ช่องเลือกอายุการใช้งาน PIN */}
              <div className="space-y-2 pt-1">
                <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                  <Clock size={14} className="text-cyan-400" /> อายุการใช้งานของรหัส PIN
                </label>

                <div className="flex flex-wrap gap-1.5">
                  {EXPIRY_PRESETS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        setExpiryPreset(opt.value);
                        if (opt.value === 'custom' && !customExpiry) {
                          setCustomExpiry(getDefaultCustomExpiry());
                        }
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                        expiryPreset === opt.value
                          ? 'bg-teal-600 border-cyan-400 text-white shadow-[0_0_12px_rgba(34,211,238,0.25)]'
                          : 'bg-[#020617] border-white/15 text-slate-300 hover:border-cyan-500/50 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {expiryPreset === 'custom' && (
                  <input
                    type="datetime-local"
                    value={customExpiry}
                    min={toLocalDateTimeInput(new Date().toISOString())}
                    onChange={(e) => setCustomExpiry(e.target.value)}
                    className="w-full bg-[#020617] border border-cyan-500/40 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-cyan-400 [color-scheme:dark]"
                  />
                )}

                <p className="text-[11px] text-slate-400">
                  {formatExpiryPreview(expiryPreset, customExpiry)}
                </p>
              </div>

              <div className="flex gap-3 mt-3 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="flex-1 py-2.5 text-slate-300 hover:text-white font-bold bg-[#020617] rounded-xl border border-white/10 transition-colors text-sm"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 py-2.5 bg-teal-600 hover:bg-teal-500 text-white font-black rounded-xl border border-cyan-400/40 shadow-lg disabled:opacity-50 transition-colors text-sm"
                >
                  {isSubmitting ? 'กำลังบันทึก...' : 'บันทึกทีมงาน'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: เปลี่ยน/ต่ออายุ PIN รายบุคคล ================= */}
      {editingExpiryStaff && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setEditingExpiryStaff(null)}
        >
          <div
            className="w-full max-w-md bg-[#0b1430] border border-cyan-500/40 rounded-2xl p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h3 className="text-sm font-black text-white flex items-center gap-1.5">
                  <Clock size={16} className="text-cyan-400" /> ตั้งค่าอายุรหัส PIN
                </h3>
                <p className="text-[11px] text-teal-300 mt-0.5">
                  {editingExpiryStaff.display_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingExpiryStaff(null)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {EXPIRY_PRESETS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setEditExpiryPreset(opt.value);
                      if (opt.value === 'custom' && !editCustomExpiry) {
                        setEditCustomExpiry(getDefaultCustomExpiry());
                      }
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                      editExpiryPreset === opt.value
                        ? 'bg-teal-600 border-cyan-400 text-white'
                        : 'bg-[#020617] border-white/15 text-slate-300 hover:border-cyan-500/50 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {editExpiryPreset === 'custom' && (
                <input
                  type="datetime-local"
                  value={editCustomExpiry}
                  min={toLocalDateTimeInput(new Date().toISOString())}
                  onChange={(e) => setEditCustomExpiry(e.target.value)}
                  className="w-full bg-[#020617] border border-cyan-500/40 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-cyan-400 [color-scheme:dark]"
                />
              )}

              <p className="text-[11px] text-slate-400">
                {formatExpiryPreview(editExpiryPreset, editCustomExpiry)}
              </p>
            </div>

            <div className="flex gap-2 pt-3 border-t border-white/10">
              <button
                type="button"
                onClick={() => setEditingExpiryStaff(null)}
                className="flex-1 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold border border-white/10"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={isSavingExpiry}
                onClick={handleSaveEditedExpiry}
                className="flex-1 py-2 bg-teal-600 hover:bg-teal-500 disabled:opacity-40 text-white rounded-xl text-xs font-black border border-cyan-400/30"
              >
                {isSavingExpiry ? 'กำลังบันทึก...' : 'บันทึกอายุ PIN'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function StaffManagement() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#020617] flex items-center justify-center text-cyan-400 font-bold">
          Loading...
        </div>
      }
    >
      <RouteGuard allowedRoles={['admin']}>
        <StaffManagementContent />
      </RouteGuard>
    </Suspense>
  );
}