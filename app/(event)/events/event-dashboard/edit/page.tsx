"use client";

import React, { useState, Suspense, useEffect, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { createClient } from '@/utils/supabase/client';
import {
  Save,
  Calendar,
  MapPin,
  Building2,
  AlignLeft,
  ArrowLeft,
  Image as ImageIcon,
  Sparkles,
  Tag,
  Loader2,
  ChevronDown,
} from 'lucide-react';

type EventCategory =
  | 'farewell_welcome'
  | 'official'
  | 'seminar'
  | 'wedding'
  | 'sport'
  | 'funeral'
  | 'other';

interface CategoryPreset {
  optionLabel: string;
  badgeText: string;
  badgeClass: string;
  defaultStartTime: string;
  labels: {
    host: string;
    venue: string;
    scheduleUrl: string;
    refUrl: string;
  };
  placeholders: {
    title: string;
    brand_name: string;
    description: string;
    location_hotel: string;
    location_district: string;
    location_province: string;
    schedule_image_url: string;
    venue_map_image_url: string;
  };
}

const CATEGORY_ORDER: EventCategory[] = [
  'farewell_welcome',
  'official',
  'seminar',
  'wedding',
  'sport',
  'funeral',
  'other',
];

const CATEGORY_CONFIG: Record<EventCategory, CategoryPreset> = {
  farewell_welcome: {
    optionLabel: 'งานพิธีแสดงความยินดี / การต้อนรับ',
    badgeText: 'งานพิธีแสดงความยินดี / การต้อนรับ',
    badgeClass: 'bg-teal-500/15 border-teal-400/40 text-teal-300',
    defaultStartTime: '09:00',
    labels: {
      host: 'หน่วยงานผู้จัด (Host)',
      venue: 'สถานที่ (ห้อง/อาคาร/โรงแรม)',
      scheduleUrl: 'URL กำหนดการ (Schedule)',
      refUrl: 'URL คำสั่ง/รายชื่อคณะทำงาน',
    },
    placeholders: {
      title: 'เช่น พิธีต้อนรับผู้อำนวยการ / งานแสดงความยินดีและมุทิตาจิต',
      brand_name: 'เช่น สำนักงานเขตพื้นที่การศึกษา / คณะครูและบุคลากร',
      description: 'ระบุชื่อ-เบอร์ติดต่อแอดมิน หรือรายละเอียดพิธีการโดยย่อ',
      location_hotel: 'เช่น ห้องประชุมทองทา โรงแรมทองธารินทร์',
      location_district: 'เช่น เมืองสุรินทร์',
      location_province: 'เช่น สุรินทร์',
      schedule_image_url: 'https://... (ลิงก์ภาพกำหนดการงานต้อนรับ/มุทิตาจิต)',
      venue_map_image_url: 'https://... (ลิงก์คำสั่งแต่งตั้ง/รายชื่อคณะทำงาน)',
    },
  },
  official: {
    optionLabel: 'งานรัฐพิธี / พิธีการทางการ',
    badgeText: 'งานรัฐพิธี / พิธีการทางการ',
    badgeClass: 'bg-amber-500/15 border-amber-400/40 text-amber-300',
    defaultStartTime: '08:00',
    labels: {
      host: 'หน่วยงานเจ้าภาพ (Host)',
      venue: 'สถานที่ประกอบพิธี (หอประชุม/อาคาร/สนาม)',
      scheduleUrl: 'URL หมายกำหนดการ / ลำดับพิธี',
      refUrl: 'URL คำสั่ง/รายชื่อคณะทำงาน',
    },
    placeholders: {
      title: 'เช่น พิธีวางพานพุ่มถวายราชสักการะ / พิธีวันสำคัญของชาติ',
      brand_name: 'เช่น จังหวัดสุรินทร์ / อำเภอ / หน่วยงานราชการเจ้าภาพ',
      description: 'ระบุชื่อ-เบอร์ติดต่อผู้ประสานงาน การแต่งกาย หรือหมายเหตุพิธีการ',
      location_hotel: 'เช่น หอประชุมจังหวัดสุรินทร์ / สนามหน้าศาลากลาง',
      location_district: 'เช่น เมืองสุรินทร์',
      location_province: 'เช่น สุรินทร์',
      schedule_image_url: 'https://... (ลิงก์หมายกำหนดการ/ลำดับพิธี)',
      venue_map_image_url: 'https://... (ลิงก์คำสั่งคณะกรรมการ/ผังวางพานพุ่ม)',
    },
  },
  seminar: {
    optionLabel: 'งานสัมมนา / การประชุม',
    badgeText: 'งานสัมมนา / การประชุม',
    badgeClass: 'bg-sky-500/15 border-sky-400/40 text-sky-300',
    defaultStartTime: '08:30',
    labels: {
      host: 'หน่วยงานผู้จัด (Host)',
      venue: 'สถานที่จัดประชุม/อบรม (ห้อง/อาคาร/โรงแรม)',
      scheduleUrl: 'URL กำหนดการประชุม/อบรม',
      refUrl: 'URL คำสั่ง/รายชื่อวิทยากร-คณะทำงาน',
    },
    placeholders: {
      title: 'เช่น การประชุมเชิงปฏิบัติการ / โครงการอบรมพัฒนาบุคลากร',
      brand_name: 'เช่น สำนักงานเขตพื้นที่การศึกษา / สมาคม / หน่วยงานผู้จัด',
      description: 'ระบุชื่อ-เบอร์ติดต่อฝ่ายลงทะเบียน หรือรุ่น/กลุ่มเป้าหมาย',
      location_hotel: 'เช่น ห้องแกรนด์บอลรูม โรงแรม... / หอประชุม...',
      location_district: 'เช่น เมืองสุรินทร์',
      location_province: 'เช่น สุรินทร์',
      schedule_image_url: 'https://... (ลิงก์ตารางอบรม/กำหนดการวิทยากร)',
      venue_map_image_url: 'https://... (ลิงก์คำสั่ง/เอกสารประกอบการประชุม)',
    },
  },
  wedding: {
    optionLabel: 'งานแต่งงาน',
    badgeText: 'งานแต่งงาน / พิธีมงคลสมรส',
    badgeClass: 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300',
    defaultStartTime: '09:00',
    labels: {
      host: 'เจ้าภาพ / ครอบครัว',
      venue: 'สถานที่จัดงาน (โรงแรม/หอประชุม/บ้าน)',
      scheduleUrl: 'URL ภาพการ์ดเชิญ / กำหนดการ',
      refUrl: 'URL แผนที่ / รายชื่อผู้รับผิดชอบ',
    },
    placeholders: {
      title: 'เช่น พิธีมงคลสมรส คุณ... & คุณ...',
      brand_name: 'เช่น ครอบครัวเจ้าสาว - ครอบครัวเจ้าบ่าว',
      description: 'ระบุชื่อ-เบอร์ติดต่อผู้ประสานงาน/ออร์แกไนเซอร์ หรือธีมสีงาน',
      location_hotel: 'เช่น ห้องจัดเลี้ยง... โรงแรม... / บ้านเจ้าสาว',
      location_district: 'เช่น เมืองสุรินทร์',
      location_province: 'เช่น สุรินทร์',
      schedule_image_url: 'https://... (ลิงก์ภาพการ์ดเชิญ/กำหนดการพิธี)',
      venue_map_image_url: 'https://... (ลิงก์แผนที่สถานที่/รายชื่อคณะทำงาน)',
    },
  },
  sport: {
    optionLabel: 'การแข่งขันกีฬา',
    badgeText: 'การแข่งขันกีฬา',
    badgeClass: 'bg-cyan-500/15 border-cyan-400/40 text-cyan-300',
    defaultStartTime: '08:00',
    labels: {
      host: 'หน่วยงาน / ผู้จัดการแข่งขัน',
      venue: 'สนามแข่งขัน / สถานที่จัด',
      scheduleUrl: 'URL โปรแกรม/ตารางการแข่งขัน',
      refUrl: 'URL คำสั่งกรรมการ / แผนผังสนาม',
    },
    placeholders: {
      title: 'เช่น การแข่งขันกีฬา... ประจำปี 2569 / กีฬาสีภายใน',
      brand_name: 'เช่น สมาคมกีฬา... / โรงเรียน / องค์กรผู้จัดการแข่งขัน',
      description: 'ระบุชื่อ-เบอร์ติดต่อฝ่ายจัดการแข่งขัน หรือประเภทกีฬา/รุ่นอายุ',
      location_hotel: 'เช่น สนามกีฬากลางจังหวัดสุรินทร์ / ยิมเนเซียม...',
      location_district: 'เช่น เมืองสุรินทร์',
      location_province: 'เช่น สุรินทร์',
      schedule_image_url: 'https://... (ลิงก์ตาราง/โปรแกรมการแข่งขัน)',
      venue_map_image_url: 'https://... (ลิงก์คำสั่งกรรมการตัดสิน/ผังสนาม)',
    },
  },
  funeral: {
    optionLabel: 'งานศพ / พิธีบำเพ็ญกุศลและฌาปนกิจ',
    badgeText: 'งานศพ / พิธีบำเพ็ญกุศลและฌาปนกิจ',
    badgeClass: 'bg-amber-500/15 border-amber-300/40 text-amber-200',
    defaultStartTime: '19:00',
    labels: {
      host: 'คณะเจ้าภาพ (Host)',
      venue: 'สถานที่ตั้งบำเพ็ญกุศล (ศาลา/วัด/บ้าน)',
      scheduleUrl: 'URL ภาพการ์ดเชิญ / กำหนดการ',
      refUrl: 'URL แผนที่วัด / รายชื่อคณะทำงาน',
    },
    placeholders: {
      title: 'เช่น งานพิธีทำบุญและฌาปนกิจศพ คุณพ่อ.../คุณแม่...',
      brand_name: 'เช่น คณะเจ้าภาพ (บุตร-ธิดา และญาติพี่น้อง)',
      description: 'ระบุชื่อ-เบอร์ติดต่อผู้ประสานงานเจ้าภาพ หรือหมายเหตุการตั้งบำเพ็ญกุศล',
      location_hotel: 'เช่น ศาลา... วัด... / บ้านเจ้าภาพเลขที่...',
      location_district: 'เช่น เมืองสุรินทร์',
      location_province: 'เช่น สุรินทร์',
      schedule_image_url: 'https://... (ลิงก์ภาพการ์ดเชิญ/กำหนดการสวดอภิธรรม-ฌาปนกิจ)',
      venue_map_image_url: 'https://... (ลิงก์แผนที่วัด/รายชื่อคณะทำงาน)',
    },
  },
  other: {
    optionLabel: 'อื่นๆ',
    badgeText: 'งานอีเวนต์ / กิจกรรมทั่วไป',
    badgeClass: 'bg-slate-700/50 border-slate-500/40 text-slate-200',
    defaultStartTime: '09:00',
    labels: {
      host: 'หน่วยงานผู้จัด (Host)',
      venue: 'สถานที่ (ห้อง/อาคาร/โรงแรม)',
      scheduleUrl: 'URL กำหนดการ (Schedule)',
      refUrl: 'URL คำสั่ง/รายชื่อคณะทำงาน',
    },
    placeholders: {
      title: 'เช่น ระบุชื่องานหรือกิจกรรม...',
      brand_name: 'เช่น ชื่อหน่วยงาน / ชมรม / ผู้จัดงาน',
      description: 'ระบุชื่อ-เบอร์ติดต่อแอดมิน หรือรายละเอียดเพิ่มเติม',
      location_hotel: 'เช่น อาคาร / ห้องประชุม / สถานที่จัดงาน',
      location_district: 'เช่น เมืองสุรินทร์',
      location_province: 'เช่น สุรินทร์',
      schedule_image_url: 'https://... (ลิงก์กำหนดการ)',
      venue_map_image_url: 'https://... (ลิงก์เอกสาร/แผนที่สถานที่)',
    },
  },
};

function normalizeCategory(raw?: string | null): EventCategory {
  const cleaned = (raw || '').trim().toLowerCase();
  if (Object.prototype.hasOwnProperty.call(CATEGORY_CONFIG, cleaned)) {
    return cleaned as EventCategory;
  }
  return 'farewell_welcome';
}

function formatDateForInput(raw?: string | null): string {
  if (!raw) return '';
  const trimmed = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return trimmed.slice(0, 10);
  }
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().split('T')[0];
}

function formatTimeForInput(raw?: string | null): string {
  if (!raw) return '';
  const trimmed = String(raw).trim();
  if (/^\d{2}:\d{2}/.test(trimmed)) {
    return trimmed.slice(0, 5);
  }
  return trimmed;
}

// แยกออกนอกคอมโพเนนต์หลัก เพื่อไม่ให้ถูก mount ใหม่ทุกครั้งที่ re-render
function HeaderWithBackButton() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const eventId = searchParams.get('event_id');
  const source = searchParams.get('source');
  const returnUrl = eventId
    ? source === 'hub'
      ? `/officialeventdashboard/hub?event_id=${eventId}`
      : `/events/event-dashboard/${eventId}`
    : '/events';

  return (
    <div className="absolute left-0 top-0">
      <button
        type="button"
        onClick={() => router.push(returnUrl)}
        className="inline-flex items-center text-sm text-slate-400 hover:text-white transition-colors bg-white/5 hover:bg-white/10 px-4 py-2 rounded-full border border-white/10"
      >
        <ArrowLeft className="w-4 h-4 mr-2" /> ยกเลิก / กลับไปที่ Dashboard
      </button>
    </div>
  );
}

function EditEventForm() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const eventId = searchParams.get('event_id');

  // รับค่า source เพื่อพิจารณาหน้าที่จะย้อนกลับ (hub หรือ dashboard)
  const source = searchParams.get('source');
  const returnUrl = eventId
    ? source === 'hub'
      ? `/officialeventdashboard/hub?event_id=${eventId}`
      : `/events/event-dashboard/${eventId}`
    : '/events';

  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [formData, setFormData] = useState<any>({});

  // ดึงข้อมูลงานเดิมมาแสดง
  useEffect(() => {
    if (!eventId) {
      router.push('/events');
      return;
    }

    const fetchEventData = async () => {
      try {
        const { data, error } = await supabase
          .from('events')
          .select('*')
          .eq('id', eventId)
          .single();

        if (error) throw error;

        setFormData({
          ...data,
          category: normalizeCategory(data.category),
          event_date: formatDateForInput(data.event_date),
          start_time: formatTimeForInput(data.start_time),
        });
      } catch (error) {
        console.error('Error fetching event:', error);
        setErrorMsg('ไม่พบข้อมูลงาน หรือเกิดข้อผิดพลาดในการโหลดข้อมูล');
      } finally {
        setIsLoading(false);
      }
    };

    fetchEventData();
  }, [eventId, router, supabase]);

  const activeCategory = normalizeCategory(formData.category);
  const activeConfig = CATEGORY_CONFIG[activeCategory];

  // จัดการเมื่อพิมพ์หรือเปลี่ยนประเภทงาน (คงค่า start_time เดิมไว้ ไม่เขียนทับ)
  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    if (name === 'category') {
      setFormData((prev: any) => ({ ...prev, category: normalizeCategory(value) }));
      return;
    }
    setFormData((prev: any) => ({ ...prev, [name]: value }));
  };

  // บันทึกข้อมูลที่แก้ไข
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!eventId) {
      setErrorMsg('ไม่พบรหัสงาน (event_id)');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg('');

    try {
      const { error } = await supabase
        .from('events')
        .update({
          title: formData.title,
          category: activeCategory,
          brand_name: formData.brand_name,
          description: formData.description,
          event_date: formData.event_date,
          start_time: formData.start_time ? formData.start_time : null,
          location_hotel: formData.location_hotel,
          location_district: formData.location_district,
          location_province: formData.location_province,
          schedule_image_url: formData.schedule_image_url,
          venue_map_image_url: formData.venue_map_image_url,
        })
        .eq('id', eventId);

      if (error) throw error;

      alert('✅ บันทึกการแก้ไขข้อมูลงานสำเร็จ!');
      router.push(returnUrl);
    } catch (error: any) {
      setErrorMsg(error.message || 'เกิดข้อผิดพลาดในการบันทึกข้อมูล');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 bg-[#1e293b] rounded-3xl border border-slate-700/50">
        <Loader2 className="w-10 h-10 text-teal-500 animate-spin mb-4" />
        <p className="text-slate-400">กำลังโหลดข้อมูลงานเดิม...</p>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-[#1e293b] rounded-3xl shadow-2xl border border-slate-700/50 overflow-hidden relative"
    >
      {/* แถบสีตกแต่งด้านบน */}
      <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-teal-500 via-cyan-500 to-blue-500" />

      <div className="p-8 sm:p-10 space-y-12">
        {errorMsg && (
          <div className="bg-red-500/10 border border-red-500/50 text-red-400 px-4 py-3 rounded-xl mb-6 text-sm">
            {errorMsg}
          </div>
        )}

        {/* แถบระบุประเภทงานที่เลือกอยู่ */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-700/50">
          <span className="text-xs font-semibold text-slate-400">รูปแบบงานปัจจุบัน:</span>
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold ${activeConfig.badgeClass}`}
          >
            <Tag className="w-3.5 h-3.5" />
            {activeConfig.badgeText}
          </span>
        </div>

        {/* หมวดหมู่ 1: ข้อมูลหลัก */}
        <section className="relative">
          <div className="flex items-center gap-3 mb-6 border-b border-slate-700/50 pb-3">
            <div className="bg-teal-500/20 p-2 rounded-lg">
              <Sparkles className="w-5 h-5 text-teal-400" />
            </div>
            <h2 className="text-lg font-bold text-white tracking-wide">1. แก้ไขข้อมูลหลักของงาน</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-5">
            <div className="md:col-span-2 group">
              <label className="block text-sm font-semibold text-slate-300 mb-2 group-focus-within:text-teal-400 transition-colors">
                ชื่องาน (Event Title) <span className="text-teal-500">*</span>
              </label>
              <input
                type="text"
                name="title"
                value={formData.title || ''}
                onChange={handleChange}
                required
                placeholder={activeConfig.placeholders.title}
                className="w-full bg-slate-900/50 border border-slate-700 border-l-4 border-l-teal-500 rounded-xl px-4 py-3.5 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500/50 focus:border-teal-400 transition-all shadow-inner"
              />
            </div>

            <div className="group">
              <label className="block text-sm font-semibold text-slate-300 mb-2 group-focus-within:text-teal-400 transition-colors">
                ประเภทของงาน (Category)
              </label>
              <div className="relative">
                <Tag className="w-5 h-5 text-slate-500 absolute left-4 top-3.5 group-focus-within:text-teal-400 transition-colors pointer-events-none" />
                <select
                  name="category"
                  value={activeCategory}
                  onChange={handleChange}
                  className="w-full bg-slate-900/50 border border-slate-700 border-l-4 border-l-teal-500 rounded-xl pl-12 pr-10 py-3.5 text-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500/50 focus:border-teal-400 transition-all shadow-inner appearance-none cursor-pointer"
                >
                  {CATEGORY_ORDER.map((key) => (
                    <option key={key} value={key} className="bg-[#0f172a] text-slate-100">
                      {CATEGORY_CONFIG[key].optionLabel}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-4 top-4 pointer-events-none" />
              </div>
            </div>

            <div className="group">
              <label className="block text-sm font-semibold text-slate-300 mb-2 group-focus-within:text-teal-400 transition-colors">
                {activeConfig.labels.host}
              </label>
              <div className="relative">
                <Building2 className="w-5 h-5 text-slate-500 absolute left-4 top-3.5 group-focus-within:text-teal-400 transition-colors pointer-events-none" />
                <input
                  type="text"
                  name="brand_name"
                  value={formData.brand_name || ''}
                  onChange={handleChange}
                  placeholder={activeConfig.placeholders.brand_name}
                  className="w-full bg-slate-900/50 border border-slate-700 border-l-4 border-l-teal-500 rounded-xl pl-12 pr-4 py-3.5 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500/50 focus:border-teal-400 transition-all shadow-inner"
                />
              </div>
            </div>

            <div className="md:col-span-2 group">
              <label className="block text-sm font-semibold text-slate-300 mb-2 group-focus-within:text-teal-400 transition-colors">
                ชื่อแอดมินผู้รับผิดชอบ / คำอธิบาย
              </label>
              <input
                type="text"
                name="description"
                value={formData.description || ''}
                onChange={handleChange}
                placeholder={activeConfig.placeholders.description}
                className="w-full bg-slate-900/50 border border-slate-700 border-l-4 border-l-teal-500 rounded-xl px-4 py-3.5 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500/50 focus:border-teal-400 transition-all shadow-inner"
              />
            </div>
          </div>
        </section>

        {/* หมวดหมู่ 2: วันเวลาและสถานที่ */}
        <section>
          <div className="flex items-center gap-3 mb-6 border-b border-slate-700/50 pb-3">
            <div className="bg-teal-500/20 p-2 rounded-lg">
              <Calendar className="w-5 h-5 text-teal-400" />
            </div>
            <h2 className="text-lg font-bold text-white tracking-wide">2. วันเวลา และสถานที่</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-5">
            <div className="group">
              <label className="block text-sm font-semibold text-slate-300 mb-2 group-focus-within:text-teal-400 transition-colors">
                วันที่จัดงาน <span className="text-teal-500">*</span>
              </label>
              <input
                type="date"
                name="event_date"
                value={formData.event_date || ''}
                onChange={handleChange}
                required
                className="w-full bg-slate-900/50 border border-slate-700 border-l-4 border-l-teal-500 rounded-xl px-4 py-3.5 text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50 focus:border-teal-400 transition-all shadow-inner [color-scheme:dark]"
              />
            </div>

            <div className="group">
              <label className="block text-sm font-semibold text-slate-300 mb-2 group-focus-within:text-teal-400 transition-colors">
                เวลาเริ่มงาน
              </label>
              <input
                type="time"
                name="start_time"
                value={formData.start_time || ''}
                onChange={handleChange}
                className="w-full bg-slate-900/50 border border-slate-700 border-l-4 border-l-teal-500 rounded-xl px-4 py-3.5 text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50 focus:border-teal-400 transition-all shadow-inner [color-scheme:dark]"
              />
            </div>

            <div className="md:col-span-2 group">
              <label className="block text-sm font-semibold text-slate-300 mb-2 group-focus-within:text-teal-400 transition-colors">
                {activeConfig.labels.venue}
              </label>
              <div className="relative">
                <MapPin className="w-5 h-5 text-slate-500 absolute left-4 top-3.5 group-focus-within:text-teal-400 transition-colors pointer-events-none" />
                <input
                  type="text"
                  name="location_hotel"
                  value={formData.location_hotel || ''}
                  onChange={handleChange}
                  placeholder={activeConfig.placeholders.location_hotel}
                  className="w-full bg-slate-900/50 border border-slate-700 border-l-4 border-l-teal-500 rounded-xl pl-12 pr-4 py-3.5 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500/50 focus:border-teal-400 transition-all shadow-inner"
                />
              </div>
            </div>

            <div className="group">
              <label className="block text-sm font-semibold text-slate-300 mb-2 group-focus-within:text-teal-400 transition-colors">
                อำเภอ
              </label>
              <input
                type="text"
                name="location_district"
                value={formData.location_district || ''}
                onChange={handleChange}
                placeholder={activeConfig.placeholders.location_district}
                className="w-full bg-slate-900/50 border border-slate-700 border-l-4 border-l-teal-500 rounded-xl px-4 py-3.5 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500/50 focus:border-teal-400 transition-all shadow-inner"
              />
            </div>

            <div className="group">
              <label className="block text-sm font-semibold text-slate-300 mb-2 group-focus-within:text-teal-400 transition-colors">
                จังหวัด
              </label>
              <input
                type="text"
                name="location_province"
                value={formData.location_province || ''}
                onChange={handleChange}
                placeholder={activeConfig.placeholders.location_province}
                className="w-full bg-slate-900/50 border border-slate-700 border-l-4 border-l-teal-500 rounded-xl px-4 py-3.5 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500/50 focus:border-teal-400 transition-all shadow-inner"
              />
            </div>
          </div>
        </section>

        {/* หมวดหมู่ 3: เอกสารแนบ */}
        <section>
          <div className="flex items-center gap-3 mb-6 border-b border-slate-700/50 pb-3">
            <div className="bg-teal-500/20 p-2 rounded-lg">
              <AlignLeft className="w-5 h-5 text-teal-400" />
            </div>
            <h2 className="text-lg font-bold text-white tracking-wide">
              3. เอกสารและข้อมูลอ้างอิง (Links)
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-5">
            <div className="group">
              <label className="block text-sm font-semibold text-slate-300 mb-2 group-focus-within:text-teal-400 transition-colors">
                {activeConfig.labels.scheduleUrl}
              </label>
              <div className="relative">
                <ImageIcon className="w-5 h-5 text-slate-500 absolute left-4 top-3.5 group-focus-within:text-teal-400 transition-colors pointer-events-none" />
                <input
                  type="url"
                  name="schedule_image_url"
                  value={formData.schedule_image_url || ''}
                  onChange={handleChange}
                  placeholder={activeConfig.placeholders.schedule_image_url}
                  className="w-full bg-slate-900/50 border border-slate-700 border-l-4 border-l-teal-500 rounded-xl pl-12 pr-4 py-3.5 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500/50 focus:border-teal-400 transition-all shadow-inner"
                />
              </div>
            </div>

            <div className="group">
              <label className="block text-sm font-semibold text-slate-300 mb-2 group-focus-within:text-teal-400 transition-colors">
                {activeConfig.labels.refUrl}
              </label>
              <div className="relative">
                <AlignLeft className="w-5 h-5 text-slate-500 absolute left-4 top-3.5 group-focus-within:text-teal-400 transition-colors pointer-events-none" />
                <input
                  type="url"
                  name="venue_map_image_url"
                  value={formData.venue_map_image_url || ''}
                  onChange={handleChange}
                  placeholder={activeConfig.placeholders.venue_map_image_url}
                  className="w-full bg-slate-900/50 border border-slate-700 border-l-4 border-l-teal-500 rounded-xl pl-12 pr-4 py-3.5 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500/50 focus:border-teal-400 transition-all shadow-inner"
                />
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Footer & Submit Button */}
      <div className="bg-slate-900/80 p-6 sm:px-10 sm:py-8 border-t border-slate-700/50 flex flex-col-reverse sm:flex-row justify-end gap-4">
        <button
          type="submit"
          disabled={isSubmitting}
          className="group relative flex items-center justify-center gap-2 px-10 py-4 bg-gradient-to-r from-teal-500 to-blue-600 hover:from-teal-400 hover:to-blue-500 text-white rounded-xl font-black text-lg transition-all duration-300 shadow-[0_0_20px_rgba(45,212,191,0.3)] hover:shadow-[0_0_30px_rgba(45,212,191,0.5)] hover:-translate-y-1 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-6 h-6 animate-spin" />
              กำลังบันทึกข้อมูล...
            </>
          ) : (
            <>
              <Save className="w-6 h-6 group-hover:scale-110 transition-transform" />
              บันทึกการแก้ไข
            </>
          )}
        </button>
      </div>
    </form>
  );
}

export default function EditEventPage() {
  return (
    <div className="min-h-screen bg-[#0f172a] py-12 px-4 sm:px-6 lg:px-8 font-sans selection:bg-teal-500/30">
      <div className="max-w-4xl mx-auto">
        {/* Header Section */}
        <div className="mb-10 text-center relative">
          <Suspense fallback={<div />}>
            <HeaderWithBackButton />
          </Suspense>

          <div className="flex justify-center mb-6 mt-12 sm:mt-0">
            <div className="bg-white/5 p-4 rounded-2xl border border-white/10 shadow-[0_0_30px_rgba(45,212,191,0.15)]">
              <img
                src="/niivaasmartevent_logo.png"
                alt="NiiVaa SmartEvent"
                className="h-10 w-auto object-contain drop-shadow-md"
              />
            </div>
          </div>

          <h1 className="text-3xl sm:text-4xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-400 via-orange-400 to-amber-200 mb-3 flex items-center justify-center gap-3">
            แก้ไขโปรเจกต์งานอีเวนต์
          </h1>
          <p className="text-slate-400 max-w-2xl mx-auto">
            ปรับปรุงข้อมูลพื้นฐานของงาน ข้อมูลจะถูกอัปเดตไปยังระบบและหน้าจอแสดงผลทั้งหมดโดยอัตโนมัติ
          </p>
        </div>

        {/* ฟอร์มครอบด้วย Suspense */}
        <Suspense
          fallback={
            <div className="flex flex-col items-center justify-center py-20 bg-[#1e293b] rounded-3xl border border-slate-700/50">
              <Loader2 className="w-10 h-10 text-teal-500 animate-spin mb-4" />
              <p className="text-slate-400">กำลังเตรียมหน้าต่างแก้ไขข้อมูล...</p>
            </div>
          }
        >
          <EditEventForm />
        </Suspense>
      </div>
    </div>
  );
}