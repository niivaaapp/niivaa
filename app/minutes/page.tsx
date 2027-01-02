import Link from 'next/link';
import LogoutButton from './LogoutButton';
import { redirect } from 'next/navigation';
import { createClient } from '@/utils/supabase/server'; // ปรับ path ตามโปรเจกต์ของคุณ
import { Mic, Plus, FileText, Users, GraduationCap, Clock, ArrowRight, Settings } from 'lucide-react';

const MODE_BADGE = {
  meeting: { label: 'การประชุม (Meeting)', color: 'bg-amber-500/15 text-amber-300 border-amber-500/30', icon: Users },
  interview: { label: 'สัมภาษณ์ (Interview)', color: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30', icon: Mic },
  classroom: { label: 'ห้องเรียน (Classroom)', color: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30', icon: GraduationCap },
};

const STATUS_BADGE: Record<string, { label: string; color: string }> = {
  draft: { label: 'รอเริ่มบันทึก', color: 'text-slate-400 bg-slate-800' },
  recording: { label: 'กำลังบันทึกเสียง', color: 'text-red-300 bg-red-950/60' },
  transcribing: { label: 'กำลังถอดเสียง AI', color: 'text-cyan-300 bg-cyan-950/60' },
  summarizing: { label: 'กำลังสรุปรายงาน', color: 'text-amber-300 bg-amber-950/60' },
  review: { label: 'รอตรวจสอบ', color: 'text-teal-300 bg-teal-950/60' },
  completed: { label: 'เสร็จสมบูรณ์', color: 'text-emerald-300 bg-emerald-950/60' },
  failed: { label: 'เกิดข้อผิดพลาด', color: 'text-red-400 bg-red-950/80' },
};

export default async function SmartMinutesDashboard() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login?app=minutes');
  }

  // 1. ค้นหา Tenant ของผู้ใช้ใน schema minutes
  let { data: memberRow } = await supabase
    .schema('minutes')
    .from('tenant_members')
    .select('tenant_id, role, tenants(id, name, org_type)')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle();

  // หากเข้าใช้งานครั้งแรก ยังไม่มี Tenant ให้สร้างอัตโนมัติ
  if (!memberRow) {
    const defaultName = user.user_metadata?.full_name
      ? `หน่วยงานของ ${user.user_metadata.full_name}`
      : 'พื้นที่ทำงาน SmartMinutes';

    const { data: newTenant } = await supabase
      .schema('minutes')
      .from('tenants')
      .insert({ name: defaultName, org_type: 'government', created_by: user.id })
      .select('id, name, org_type')
      .single();

    if (newTenant) {
      await supabase
        .schema('minutes')
        .from('tenant_members')
        .insert({ tenant_id: newTenant.id, user_id: user.id, role: 'owner' });

      memberRow = { tenant_id: newTenant.id, role: 'owner', tenants: newTenant } as any;
    }
  }

  const tenant = Array.isArray(memberRow?.tenants) ? memberRow.tenants[0] : memberRow?.tenants;

  // 2. ดึงรายการเซสชันการบันทึกเสียงล่าสุด
  const { data: sessions } = await supabase
    .schema('minutes')
    .from('sessions')
    .select('id, title, mode, status, duration_seconds, created_at')
    .eq('tenant_id', tenant?.id)
    .order('created_at', { ascending: false })
    .limit(30);

  return (
    <div className="min-h-screen bg-slate-950 text-white p-4 md:p-8">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/10 pb-6">
          <div>
            <div className="flex items-center gap-2 text-amber-400 text-xs font-bold uppercase tracking-wider">
              <Mic size={14} /> NiiVaa SmartMinutes
            </div>
            <h1 className="text-2xl md:text-3xl font-black mt-1">
              {tenant?.name || 'ศูนย์จัดทำรายงานการประชุม AI'}
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              บันทึกเสียง ถอดความ และสรุปรายงาน 5 วาระราชการ สัมภาษณ์ และห้องเรียนอัตโนมัติ
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/minutes/settings"
              className="px-4 py-2.5 border border-slate-700 hover:border-slate-500 text-slate-300 rounded-xl text-sm font-semibold flex items-center gap-2 transition"
            >
              <Settings size={16} /> แม่แบบเอกสาร
            </Link>
            
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/minutes/settings"
              className="px-4 py-2.5 border border-slate-700 hover:border-slate-500 text-slate-300 rounded-xl text-sm font-semibold flex items-center gap-2 transition"
            >
              <Settings size={16} /> ตั้งค่าหน่วยงาน
            </Link>
            <Link
              href="/minutes/new"
              className="px-5 py-2.5 bg-gradient-to-r from-amber-500 to-teal-500 hover:opacity-90 text-slate-950 font-black rounded-xl text-sm flex items-center gap-2 shadow-lg shadow-amber-500/20 transition"
            >
              <Plus size={18} strokeWidth={3} /> เริ่มบันทึกใหม่ (New Session)
            </Link>
            <LogoutButton />
          </div>
        </div>

        {/* รายการเซสชัน */}
        {!sessions || sessions.length === 0 ? (
          <div className="border border-dashed border-slate-800 bg-slate-900/40 rounded-3xl p-12 text-center space-y-4">
            <div className="w-14 h-14 bg-amber-500/10 border border-amber-500/20 rounded-2xl flex items-center justify-center mx-auto text-amber-400">
              <FileText size={28} />
            </div>
            <h2 className="text-xl font-bold">ยังไม่มีรายการบันทึกเสียง</h2>
            <p className="text-sm text-slate-400 max-w-md mx-auto">
              เริ่มต้นสร้างห้องบันทึกเสียงการประชุม สัมภาษณ์ หรือห้องเรียน เพื่อให้ AI ช่วยถอดเสียงและจัดทำเอกสารให้คุณ
            </p>
            <div className="pt-2">
              <Link
                href="/minutes/new"
                className="inline-flex items-center gap-2 px-6 py-3 bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold rounded-xl transition"
              >
                <Plus size={18} /> สร้างรายการแรกเลย
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {sessions.map((item) => {
              const modeInfo = MODE_BADGE[item.mode as keyof typeof MODE_BADGE] || MODE_BADGE.meeting;
              const statusInfo = STATUS_BADGE[item.status] || STATUS_BADGE.draft;
              const ModeIcon = modeInfo.icon;
              // ถ้ารอเริ่มหรือกำลังอัด ให้เข้าหน้า /record ถ้าเสร็จแล้วเข้า /editor
              const targetHref =
                item.status === 'draft' || item.status === 'recording'
                  ? `/minutes/session/${item.id}/record`
                  : `/minutes/session/${item.id}/editor`;

              return (
                <Link
                  key={item.id}
                  href={targetHref}
                  className="group border border-slate-800 hover:border-teal-400/50 bg-slate-900/70 rounded-2xl p-5 flex flex-col justify-between gap-4 transition-all hover:-translate-y-0.5"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${modeInfo.color}`}>
                        <ModeIcon size={12} /> {modeInfo.label}
                      </span>
                      <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${statusInfo.color}`}>
                        {statusInfo.label}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-white group-hover:text-teal-300 transition line-clamp-2">
                      {item.title}
                    </h3>
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-400 border-t border-slate-800 pt-3">
                    <span className="flex items-center gap-1">
                      <Clock size={12} />
                      {new Date(item.created_at).toLocaleDateString('th-TH', {
                        day: 'numeric',
                        month: 'short',
                        year: '2-digit',
                      })}
                    </span>
                    <span className="flex items-center gap-1 text-teal-400 font-semibold group-hover:translate-x-1 transition-transform">
                      เปิดดู <ArrowRight size={12} />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}