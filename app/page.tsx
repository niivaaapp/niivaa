"use client";

import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
// นำเข้าไอคอน BookOpen สำหรับระบบสอบ และ Users สำหรับระบบสมาคม
import { Music, LayoutGrid, LogOut, ArrowRight, Sparkles, GraduationCap, BookOpen, Users, Mic } from 'lucide-react';

export default function LaunchpadPage() {
  const router = useRouter();

  // 🌟 เพิ่มฟังก์ชันช่วยตรวจสอบล็อกอินก่อนเด้งไปแอปต่างๆ
  const navigateToApp = async (appCode: string) => {
    const { data: { session } } = await supabase.auth.getSession();
    if (session) {
      // ตัด status=returning_user& ออก เพื่อให้หน้า welcome เช็กสิทธิ์ของแอปนั้นๆ จริงๆ
      router.push(`/welcome?app=${appCode}`);
    } else {
      router.push(`/login?app=${appCode}`);
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/');
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#020617] via-[#0f172a] to-[#020617] text-white flex flex-col justify-between p-6 select-none">

      {/* ส่วนบน: แถบหัวเรื่องบอร์ด */}
      <div className="max-w-6xl w-full mx-auto flex justify-between items-center border-b border-white/5 pb-4">
        <div className="flex items-center gap-2">
          <img
            src="/niivaalogo.png"
            alt="NIIVAA Logo"
            className="h-8 md:h-10 w-auto object-contain drop-shadow-[0_0_10px_rgba(34,211,238,0.3)]"
          />
        </div>
      </div>

      {/* ส่วนกลาง: ศูนย์รวมการเข้าถึงบริการหลัก */}
      <div className="max-w-6xl w-full mx-auto text-center space-y-10 my-auto py-12">
        <div className="space-y-3">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-cyan-500/10 border border-cyan-500/20 rounded-full text-cyan-400 text-[10px] font-black uppercase tracking-widest mx-auto animate-pulse">
            <Sparkles size={10} /> แพลตฟอร์มบริหารจัดการแบบครบวงจร
          </div>
          <h1 className="text-3xl md:text-5xl font-black tracking-tight">
            ยินดีต้อนรับสู่ <span className="bg-gradient-to-r from-white via-cyan-200 to-cyan-400 bg-clip-text text-transparent">NIIVAA Workspace</span>
          </h1>
          <p className="text-xs md:text-sm text-gray-400 max-w-md mx-auto">
            กรุณาเลือกบริการหรือโมดูลการทำงานที่ท่านต้องการเข้าใช้งานด้านล่างนี้
          </p>
        </div>

        {/* 📦 แผงปุ่มทางเลือกบริการ (5 การ์ด: จัดกึ่งกลาง 3 + 2 บนจอใหญ่) */}
        <div className="flex flex-wrap justify-center items-stretch gap-6 max-w-6xl mx-auto pt-4">

          {/* 🟢 การ์ดที่ 1: NiiVaa SmartMedia&Karaoke */}
          <div
            onClick={() => navigateToApp('media')}
            className="w-full sm:w-[calc(50%-0.75rem)] lg:w-[calc(33.333%-1rem)] p-6 bg-gradient-to-br from-cyan-500/10 to-blue-500/5 hover:from-cyan-500/20 hover:to-blue-500/10 border border-cyan-500/20 hover:border-cyan-400 rounded-3xl cursor-pointer flex flex-col justify-between items-start text-left gap-6 group hover:scale-[1.03] transition-all duration-300 shadow-lg shadow-cyan-500/5"
          >
            <div className="space-y-2">
              <div className="p-3 bg-cyan-500/10 border border-cyan-500/20 rounded-2xl text-cyan-400 w-fit group-hover:bg-cyan-500 group-hover:text-black transition-all">
                <Music size={20} />
              </div>
              <h2 className="text-base font-black text-white group-hover:text-cyan-300 transition-colors">
                NiiVaa SmartMedia&Karaoke
              </h2>
              <p className="text-xs text-gray-400 leading-relaxed">
                ระบบจัดการคลังสื่อมัลติมีเดีย ดนตรี และคาราโอเกะ พร้อมระบบแผงควบคุมการฉายขึ้นจอภาพเวที (Matrix Control) แบบครบวงจร
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-black text-cyan-400 group-hover:translate-x-1 transition-transform mt-auto">
              เปิดใช้งานสตูดิโอ <ArrowRight size={12} strokeWidth={3} />
            </div>
          </div>

          {/* 🟣 การ์ดที่ 2: NiiVaa SmartEvent */}
          <div
            onClick={() => navigateToApp('event')}
            className="w-full sm:w-[calc(50%-0.75rem)] lg:w-[calc(33.333%-1rem)] p-6 bg-gradient-to-br from-purple-500/10 to-indigo-500/5 hover:from-purple-500/20 hover:to-indigo-500/10 border border-white/5 hover:border-purple-400 rounded-3xl cursor-pointer flex flex-col justify-between items-start text-left gap-6 group hover:scale-[1.03] transition-all duration-300 shadow-lg shadow-purple-500/5"
          >
            <div className="space-y-2">
              <div className="p-3 bg-white/5 border border-white/10 rounded-2xl text-gray-400 w-fit group-hover:bg-purple-500 group-hover:text-black transition-all">
                <LayoutGrid size={20} />
              </div>
              <h2 className="text-base font-black text-white group-hover:text-purple-300 transition-colors">
                NiiVaa SmartEvent
              </h2>
              <p className="text-xs text-gray-400 leading-relaxed">
                ศูนย์รวมระบบบริหารจัดงานดิจิทัลอัจฉริยะ สำหรับองค์กร ORGANIZER และพิธีกรทุกระดับ
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-black text-purple-400 group-hover:translate-x-1 transition-transform mt-auto">
              ดูแพ็กเกจและเข้าใช้งาน <ArrowRight size={12} strokeWidth={3} />
            </div>
          </div>

          {/* 🟢 การ์ดที่ 3: NiiVaa SmartSchool */}
          <div
            onClick={() => navigateToApp('school')}
            className="w-full sm:w-[calc(50%-0.75rem)] lg:w-[calc(33.333%-1rem)] p-6 bg-gradient-to-br from-emerald-500/10 to-teal-500/5 hover:from-emerald-500/20 hover:to-teal-500/10 border border-emerald-500/20 hover:border-emerald-400 rounded-3xl cursor-pointer flex flex-col justify-between items-start text-left gap-6 group hover:scale-[1.03] transition-all duration-300 shadow-lg shadow-emerald-500/5 relative overflow-hidden"
          >
            <div className="space-y-2">
              <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl text-emerald-400 w-fit group-hover:bg-emerald-500 group-hover:text-black transition-all">
                <GraduationCap size={20} />
              </div>
              <div>
                <h2 className="text-base font-black text-white group-hover:text-emerald-300 transition-colors">
                  NiiVaa SmartSchool
                </h2>
                <p className="text-xs font-semibold text-emerald-300/90 mt-0.5">
                  ระบบบริหารสถานศึกษา
                </p>
              </div>
              <p className="text-xs text-gray-400 leading-relaxed">
                ระบบบริหารงานแผนงาน พัสดุ การเงิน บริหารวิชาการ และงานบุคคล แบบอัตโนมัติสมบูรณ์แบบ
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-400 group-hover:translate-x-1 transition-transform mt-auto">
              เข้าสู่ระบบ <ArrowRight size={12} strokeWidth={3} />
            </div>
          </div>

          {/* 🟠 การ์ดที่ 4: NiiVaa SmartExam */}
          <div
            onClick={() => navigateToApp('exam')}
            className="w-full sm:w-[calc(50%-0.75rem)] lg:w-[calc(33.333%-1rem)] p-6 bg-gradient-to-br from-orange-500/10 to-amber-500/5 hover:from-orange-500/20 hover:to-amber-500/10 border border-white/5 hover:border-orange-400 rounded-3xl cursor-pointer flex flex-col justify-between items-start text-left gap-6 group hover:scale-[1.03] transition-all duration-300 shadow-lg shadow-orange-500/5"
          >
            <div className="space-y-2">
              <div className="p-3 bg-orange-500/10 border border-orange-500/20 rounded-2xl text-orange-400 w-fit group-hover:bg-orange-500 group-hover:text-black transition-all">
                <BookOpen size={20} />
              </div>
              <h2 className="text-base font-black text-white group-hover:text-orange-300 transition-colors">
                NiiVaa SmartExam
              </h2>
              <p className="text-xs text-gray-400 leading-relaxed">
                แพลตฟอร์ม e-Exam อัจฉริยะ สร้างข้อสอบอัตโนมัติด้วย AI พร้อมระบบจัดการสอบและวิเคราะห์ผล
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-black text-orange-400 group-hover:translate-x-1 transition-transform mt-auto">
              เข้าสู่ระบบสอบ <ArrowRight size={12} strokeWidth={3} />
            </div>
          </div>

          {/* 🔵 การ์ดที่ 5: NiiVaa SmartAssociation */}
          <div
            onClick={() => navigateToApp('association')}
            className="w-full sm:w-[calc(50%-0.75rem)] lg:w-[calc(33.333%-1rem)] p-6 bg-gradient-to-br from-sky-500/10 to-teal-500/5 hover:from-sky-500/20 hover:to-teal-500/10 border border-sky-500/20 hover:border-sky-400 rounded-3xl cursor-pointer flex flex-col justify-between items-start text-left gap-6 group hover:scale-[1.03] transition-all duration-300 shadow-lg shadow-sky-500/5"
          >
            <div className="space-y-2">
              <div className="p-3 bg-sky-500/10 border border-sky-500/20 rounded-2xl text-sky-400 w-fit group-hover:bg-sky-400 group-hover:text-black transition-all">
                <Users size={20} />
              </div>
              <div>
                <h2 className="text-base font-black text-white group-hover:text-sky-300 transition-colors">
                  NiiVaa SmartAssociation
                </h2>
                <p className="text-xs font-semibold text-sky-300/90 mt-0.5">
                  ระบบบริหารจัดการสมาคมและชมรม
                </p>
              </div>
              <p className="text-xs text-gray-400 leading-relaxed">
                ระบบทะเบียนสมาชิก ผู้รับประโยชน์ สวัสดิการ บัญชีรายรับ-รายจ่าย และรายงานพิมพ์ A4 แบบครบวงจร
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-black text-sky-400 group-hover:translate-x-1 transition-transform mt-auto">
              เข้าสู่ระบบสมาคม <ArrowRight size={12} strokeWidth={3} />
            </div>
          </div>

          {/* 🟡 การ์ดที่ 6: NiiVaa SmartMinutes */}
          <div
            onClick={() => navigateToApp('minutes')}
            className="w-full sm:w-[calc(50%-0.75rem)] lg:w-[calc(33.333%-1rem)] p-6 bg-gradient-to-br from-amber-500/10 to-teal-500/5 hover:from-amber-500/20 hover:to-teal-500/10 border border-amber-500/20 hover:border-amber-400 rounded-3xl cursor-pointer flex flex-col justify-between items-start text-left gap-6 group hover:scale-[1.03] transition-all duration-300 shadow-lg shadow-amber-500/5"
          >
            <div className="space-y-2">
              <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-2xl text-amber-400 w-fit group-hover:bg-amber-400 group-hover:text-black transition-all">
                <Mic size={20} />
              </div>
              <div>
                <h2 className="text-base font-black text-white group-hover:text-amber-300 transition-colors">
                  NiiVaa SmartMinutes
                </h2>
                <p className="text-xs font-semibold text-amber-300/90 mt-0.5">
                  ผู้ช่วย AI จัดทำรายงานการประชุมและสรุปเสียง
                </p>
              </div>
              <p className="text-xs text-gray-400 leading-relaxed">
                บันทึกเสียง ถอดความ และจัดทำรายงานการประชุม 5 วาระราชการ สัมภาษณ์ และสรุปห้องเรียน พร้อมพิมพ์ Word และสร้าง Infographic อัตโนมัติ
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-black text-amber-400 group-hover:translate-x-1 transition-transform mt-auto">
              เข้าสู่ระบบจดบันทึก AI <ArrowRight size={12} strokeWidth={3} />
            </div>
          </div>

        </div>
      </div>

      {/* ส่วนล่างสุด: เครดิตแพลตฟอร์ม */}
      <div className="max-w-6xl w-full mx-auto text-center text-[10px] text-gray-600 border-t border-white/5 pt-4">
        &copy; {new Date().getFullYear()} NIIVAA Online Smart Media Platform. All Rights Reserved.
      </div>

    </div>
  );
}