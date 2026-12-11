'use client';

import { useEffect, useState } from 'react';
import { createBrowserClient } from '@supabase/ssr';
import { Clock, MailCheck, FileText, AlertTriangle, X, Loader2, CheckCircle2 } from 'lucide-react';

const SMART_SCHOOL_APP_ID = 'd4444444-4444-4444-4444-444444444444';
const NIIVAA_OFFICIAL_EMAIL = 'contact@niivaa.com'; // ✏️ เปลี่ยนเป็นอีเมลรับเรื่องของ NiiVaa

export default function SubscriptionBanner() {
  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  const [loading, setLoading] = useState(true);
  const [orgId, setOrgId] = useState<string | null>(null);
  const [daysLeft, setDaysLeft] = useState<number>(45);
  const [verification, setVerification] = useState<any>(null);

  // Modal State
  const [showModal, setShowModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    school_name: '',
    school_code: '',
    affiliation: 'สพฐ.',
    official_email: '',
    contact_name: '',
    contact_phone: '',
    school_size: 'ขนาดกลาง (120-500 คน)',
  });

  useEffect(() => {
    fetchSubscriptionStatus();
  }, []);

  const fetchSubscriptionStatus = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // 1. หา org_id ของผู้ใช้
      const { data: member } = await supabase
        .from('organization_members')
        .select('org_id')
        .eq('profile_id', user.id)
        .limit(1)
        .maybeSingle();

      if (!member?.org_id) return;
      setOrgId(member.org_id);

      // 2. ดึงวันหมดอายุของ SmartSchool
      const { data: sub } = await supabase
        .from('subscriptions')
        .select('valid_until, plans!inner(app_id)')
        .eq('org_id', member.org_id)
        .eq('plans.app_id', SMART_SCHOOL_APP_ID)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (sub?.valid_until) {
        const diffMs = new Date(sub.valid_until).getTime() - Date.now();
        setDaysLeft(Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
      }

      // 3. ดึงสถานะการยืนยันสถานศึกษา
      const { data: verif } = await supabase
        .from('school_verifications')
        .select('*')
        .eq('org_id', member.org_id)
        .maybeSingle();

      if (verif) {
        setVerification(verif);
        setFormData({
          school_name: verif.school_name || '',
          school_code: verif.school_code || '',
          affiliation: verif.affiliation || 'สพฐ.',
          official_email: verif.official_email || '',
          contact_name: verif.contact_name || '',
          contact_phone: verif.contact_phone || '',
          school_size: verif.school_size || 'ขนาดกลาง (120-500 คน)',
        });
      }
    } catch (err) {
      console.error('Load subscription error:', err);
    } finally {
      setLoading(false);
    }
  };

  // บันทึกคำขอปลดล็อก 45 วัน หรือ ขอใบเสนอราคา
  const handleSubmit = async (e: React.FormEvent, targetStatus: 'pending_45d' | 'quotation_requested') => {
    e.preventDefault();
    if (!orgId) return;
    setSubmitting(true);

    try {
      const { data, error } = await supabase
        .from('school_verifications')
        .upsert(
          {
            org_id: orgId,
            ...formData,
            verification_status: targetStatus,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'org_id' }
        )
        .select()
        .single();

      if (error) throw error;
      setVerification(data);
      setShowModal(false);
    } catch (err: any) {
      alert('บันทึกข้อมูลไม่สำเร็จ: ' + err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || !orgId) return null;

  const status = verification?.verification_status; // null | 'pending_45d' | 'approved_45d' | 'quotation_requested'
  const isExpired = daysLeft <= 0;

  // เลือกรูปแบบแถบแจ้งเตือนตามสถานะ
  let bannerStyle = 'bg-emerald-950/60 border-emerald-500/30 text-emerald-200';
  let bannerIcon = <Clock size={18} className="text-emerald-400 shrink-0" />;
  let bannerText = `ทดลองใช้งานฟรี (ช่วงพัฒนา) — เหลือเวลาอีก ${daysLeft} วัน`;
  let actionButton: React.ReactNode = null;

  if (status === 'quotation_requested') {
    bannerStyle = 'bg-blue-950/60 border-blue-500/40 text-blue-200';
    bannerIcon = <CheckCircle2 size={18} className="text-blue-400 shrink-0" />;
    bannerText = `ได้รับคำขอใบเสนอราคาสำหรับ "${verification.school_name}" แล้ว ทีมงานจะติดต่อกลับโดยเร็วที่สุด`;
  } else if (status === 'approved_45d') {
    if (daysLeft <= 15) {
      bannerStyle = isExpired
        ? 'bg-red-950/70 border-red-500/50 text-red-200'
        : 'bg-amber-950/70 border-amber-500/50 text-amber-200';
      bannerIcon = <FileText size={18} className={isExpired ? 'text-red-400 shrink-0' : 'text-amber-400 shrink-0'} />;
      bannerText = isExpired
        ? 'ครบกำหนดใช้งานช่วงปลดล็อก 45 วันแล้ว หากประสงค์ใช้งานต่อ กรุณาติดต่อเพื่อจัดทำใบเสนอราคา'
        : `ช่วงปลดล็อกฟรี 45 วัน เหลืออีก ${daysLeft} วัน หากประสงค์ใช้งานต่อ กรุณาแจ้งขอใบเสนอราคา`;
      actionButton = (
        <button
          onClick={() => setShowModal(true)}
          className="px-4 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-lg transition shrink-0"
        >
          ขอใบเสนอราคา
        </button>
      );
    } else {
      bannerText = `ปลดล็อกสิทธิ์สถานศึกษา "${verification.school_name}" แล้ว — เหลือเวลาอีก ${daysLeft} วัน`;
    }
  } else if (status === 'pending_45d') {
    bannerStyle = 'bg-cyan-950/60 border-cyan-500/40 text-cyan-200';
    bannerIcon = <MailCheck size={18} className="text-cyan-400 shrink-0" />;
    bannerText = `บันทึกข้อมูลแล้ว! กรุณาส่งอีเมลทางการจาก ${verification.official_email} มาที่ ${NIIVAA_OFFICIAL_EMAIL} เพื่อปลดล็อกฟรีอีก 45 วัน`;
  } else if (daysLeft <= 7) {
    // ช่วง 7 วันสุดท้ายของ 45 วันแรก หรือหมดเวลาแล้ว
    bannerStyle = isExpired
      ? 'bg-red-950/70 border-red-500/50 text-red-200'
      : 'bg-amber-950/70 border-amber-500/50 text-amber-200';
    bannerIcon = <AlertTriangle size={18} className={isExpired ? 'text-red-400 shrink-0' : 'text-amber-400 shrink-0'} />;
    bannerText = isExpired
      ? 'ครบกำหนดทดลองใช้ฟรี 45 วันแล้ว — ส่งอีเมลทางการจากสถานศึกษาเพื่อปลดล็อกใช้งานฟรีเพิ่มอีก 45 วัน'
      : `ทดลองใช้ฟรีเหลืออีก ${daysLeft} วัน — ลงทะเบียนอีเมลสถานศึกษาเพื่อปลดล็อกใช้ฟรีเพิ่มอีก 45 วัน`;
    actionButton = (
      <button
        onClick={() => setShowModal(true)}
        className="px-4 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs rounded-lg transition shrink-0"
      >
        ปลดล็อกฟรี +45 วัน
      </button>
    );
  }

  const isQuotationMode = status === 'approved_45d';

  return (
    <>
      {/* แถบแจ้งเตือนด้านบน */}
      <div className={`w-full border-b px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm ${bannerStyle}`}>
        <div className="flex items-center gap-2.5">
          {bannerIcon}
          <span className="font-medium">{bannerText}</span>
        </div>
        {actionButton}
      </div>

      {/* Modal กรอกข้อมูลสถานศึกษา */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-white/10 rounded-2xl max-w-lg w-full p-6 text-white shadow-2xl relative">
            <button onClick={() => setShowModal(false)} className="absolute right-4 top-4 text-slate-400 hover:text-white">
              <X size={20} />
            </button>

            <h3 className="text-lg font-bold text-emerald-400 mb-1">
              {isQuotationMode ? 'แจ้งข้อมูลเพื่อจัดทำใบเสนอราคา' : 'ลงทะเบียนปลดล็อกใช้งานฟรีอีก 45 วัน'}
            </h3>
            <p className="text-xs text-slate-400 mb-5">
              {isQuotationMode
                ? 'กรุณาตรวจสอบข้อมูลสถานศึกษาเพื่อให้ทีมงานจัดทำใบเสนอราคาอย่างเป็นทางการ'
                : `กรอกข้อมูลสถานศึกษาด้านล่าง จากนั้นส่งอีเมลทางการของสถานศึกษามาที่ ${NIIVAA_OFFICIAL_EMAIL}`}
            </p>

            <form onSubmit={(e) => handleSubmit(e, isQuotationMode ? 'quotation_requested' : 'pending_45d')} className="space-y-3 text-sm">
              <div>
                <label className="text-xs text-slate-400">ชื่อสถานศึกษา *</label>
                <input
                  required
                  value={formData.school_name}
                  onChange={(e) => setFormData({ ...formData, school_name: e.target.value })}
                  placeholder="เช่น โรงเรียนสุรวิทยาคาร / วิทยาลัยเทคนิคสุรินทร์"
                  className="w-full mt-1 bg-slate-950 border border-white/10 rounded-xl px-3 py-2 outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-400">รหัสสถานศึกษา 10 หลัก</label>
                  <input
                    value={formData.school_code}
                    onChange={(e) => setFormData({ ...formData, school_code: e.target.value })}
                    placeholder="1032xxxxxx"
                    className="w-full mt-1 bg-slate-950 border border-white/10 rounded-xl px-3 py-2 outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400">สังกัด</label>
                  <select
                    value={formData.affiliation}
                    onChange={(e) => setFormData({ ...formData, affiliation: e.target.value })}
                    className="w-full mt-1 bg-slate-950 border border-white/10 rounded-xl px-3 py-2 outline-none focus:border-emerald-500"
                  >
                    <option value="สพฐ.">สพฐ. (การศึกษาขั้นพื้นฐาน)</option>
                    <option value="สอศ. (อาชีวศึกษา)">อาชีวศึกษา (สอศ.)</option>
                    <option value="อปท.">อปท. / อบจ. / เทศบาล</option>
                    <option value="เอกชน">เอกชน (สช.)</option>
                    <option value="สกร. (กศน. เดิม)">ศูนย์ส่งเสริมการเรียนรู้ระดับอำเภอ (สกร. / กศน. เดิม)</option>
                    <option value="อื่นๆ">อื่นๆ</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs text-slate-400">อีเมลทางการของสถานศึกษา *</label>
                <input
                  required
                  type="email"
                  value={formData.official_email}
                  onChange={(e) => setFormData({ ...formData, official_email: e.target.value })}
                  placeholder="saraban@school.ac.th"
                  className="w-full mt-1 bg-slate-950 border border-white/10 rounded-xl px-3 py-2 outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-400">ชื่อผู้ประสานงาน *</label>
                  <input
                    required
                    value={formData.contact_name}
                    onChange={(e) => setFormData({ ...formData, contact_name: e.target.value })}
                    placeholder="ชื่อ-สกุล / ตำแหน่ง"
                    className="w-full mt-1 bg-slate-950 border border-white/10 rounded-xl px-3 py-2 outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400">เบอร์โทรศัพท์ *</label>
                  <input
                    required
                    value={formData.contact_phone}
                    onChange={(e) => setFormData({ ...formData, contact_phone: e.target.value })}
                    placeholder="08x-xxx-xxxx"
                    className="w-full mt-1 bg-slate-950 border border-white/10 rounded-xl px-3 py-2 outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs text-slate-400">ขนาดสถานศึกษา</label>
                <select
                  value={formData.school_size}
                  onChange={(e) => setFormData({ ...formData, school_size: e.target.value })}
                  className="w-full mt-1 bg-slate-950 border border-white/10 rounded-xl px-3 py-2 outline-none focus:border-emerald-500"
                >
                  <option value="ขนาดเล็ก (ไม่เกิน 120 คน)">ขนาดเล็ก (ไม่เกิน 120 คน)</option>
                  <option value="ขนาดกลาง (120-500 คน)">ขนาดกลาง (120-500 คน)</option>
                  <option value="ขนาดใหญ่ (501-1,500 คน)">ขนาดใหญ่ (501-1,500 คน)</option>
                  <option value="ขนาดใหญ่พิเศษ (1,500 คนขึ้นไป)">ขนาดใหญ่พิเศษ (1,500 คนขึ้นไป)</option>
                </select>
              </div>

              <button disabled={submitting} type="submit" className="w-full mt-2 py-2.5 bg-emerald-600 hover:bg-emerald-500 font-bold rounded-xl flex items-center justify-center gap-2 transition disabled:opacity-50">
                {submitting && <Loader2 size={16} className="animate-spin" />}
                {isQuotationMode ? 'ส่งคำขอใบเสนอราคา' : 'บันทึกข้อมูลเพื่อขอปลดล็อก 45 วัน'}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}