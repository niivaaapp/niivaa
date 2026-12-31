'use client';

import { useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/utils/supabase/client'; // ปรับ path ตามโปรเจกต์ของคุณ
import { TenantSettings, DirectoryPerson } from '@/lib/minutes/types';
import {
  ArrowLeft,
  Save,
  Plus,
  Trash2,
  Building2,
  UserCheck,
  Users,
  CheckCircle2,
  Loader2,
} from 'lucide-react';

interface Props {
  tenantId: string;
  initialName: string;
  initialOrgType: string;
  initialSettings: TenantSettings;
}

const ORG_TYPES = [
  { value: 'government', label: 'หน่วยงานราชการ (อบต. / เทศบาล / อำเภอ / สาธารณสุข / เกษตร)' },
  { value: 'school', label: 'สถานศึกษา (โรงเรียน / วิทยาลัย)' },
  { value: 'association', label: 'สมาคม / ชมรม' },
  { value: 'foundation_temple', label: 'มูลนิธิ / วัด' },
  { value: 'company', label: 'บริษัทเอกชน / ห้างหุ้นส่วน' },
  { value: 'personal', label: 'บุคคลทั่วไป / นักเรียน-นักศึกษา' },
];

export default function SettingsClient({
  tenantId,
  initialName,
  initialOrgType,
  initialSettings,
}: Props) {
  const supabase = createClient();

  const [tenantName, setTenantName] = useState(initialName);
  const [orgType, setOrgType] = useState(initialOrgType);
  const [settings, setSettings] = useState<TenantSettings>(initialSettings);

  // State สำหรับเพิ่มรายชื่อใหม่ในทะเบียนบุคลากร
  const [newPersonName, setNewPersonName] = useState('');
  const [newPersonPos, setNewPersonPos] = useState('');
  const [newPersonGroup, setNewPersonGroup] = useState<'attendee' | 'participant'>('attendee');

  const [saving, setSaving] = useState(false);
  const [savedOk, setSavedOk] = useState(false);

  const handleAddPerson = () => {
    if (!newPersonName.trim()) return;
    const item: DirectoryPerson = {
      id: crypto.randomUUID(),
      name: newPersonName.trim(),
      position: newPersonPos.trim(),
      default_group: newPersonGroup,
    };
    setSettings((prev) => ({
      ...prev,
      directory: [...prev.directory, item],
    }));
    setNewPersonName('');
    setNewPersonPos('');
  };

  const handleRemovePerson = (id: string) => {
    setSettings((prev) => ({
      ...prev,
      directory: prev.directory.filter((p) => p.id !== id),
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    setSavedOk(false);
    try {
      const { error } = await supabase
        .schema('minutes')
        .from('tenants')
        .update({
          name: tenantName.trim() || 'หน่วยงานของฉัน',
          org_type: orgType,
          default_settings: settings,
          updated_at: new Date().toISOString(),
        })
        .eq('id', tenantId);

      if (error) throw error;
      setSavedOk(true);
      setTimeout(() => setSavedOk(false), 3000);
    } catch (err: any) {
      alert(`บันทึกไม่สำเร็จ: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white p-4 md:p-8">
      <div className="max-w-4xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <Link
              href="/minutes"
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white mb-2"
            >
              <ArrowLeft size={14} /> กลับหน้าแดชบอร์ด
            </Link>
            <h1 className="text-2xl font-black">ตั้งค่าหน่วยงานและทะเบียนรายชื่อ (Settings)</h1>
            <p className="text-xs text-slate-400 mt-1">
              กำหนดค่าเริ่มต้นครั้งเดียว ระบบจะดึงไปเติมให้อัตโนมัติทุกครั้งที่สร้างการประชุมใหม่
            </p>
          </div>

          <button
            onClick={handleSave}
            disabled={saving}
            className="px-6 py-3 bg-gradient-to-r from-amber-500 to-teal-500 hover:opacity-90 disabled:opacity-50 text-slate-950 font-black rounded-xl text-sm flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 shrink-0"
          >
            {saving ? (
              <Loader2 size={18} className="animate-spin" />
            ) : savedOk ? (
              <CheckCircle2 size={18} />
            ) : (
              <Save size={18} />
            )}
            {saving ? 'กำลังบันทึก...' : savedOk ? 'บันทึกเรียบร้อย' : 'บันทึกการตั้งค่า (Save)'}
          </button>
        </div>

        {/* ส่วนที่ 1: ข้อมูลหน่วยงาน สถานที่ประจำ และรูปแบบตัวเลข */}
        <section className="bg-slate-900/70 border border-slate-800 rounded-2xl p-6 space-y-5">
          <h2 className="text-base font-bold text-amber-400 flex items-center gap-2">
            <Building2 size={18} /> 1. ข้อมูลหน่วยงาน สถานที่ประจำ และฟอนต์เอกสาร
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300">ชื่อหน่วยงาน (Organization Name)</label>
              <input
                type="text"
                value={tenantName}
                onChange={(e) => {
                  setTenantName(e.target.value);
                  setSettings((prev) => ({
                    ...prev,
                    venue: { ...prev.venue, org_name: e.target.value },
                  }));
                }}
                placeholder="เช่น สำนักงาน... / สถานศึกษา... / สมาคม..."
                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 focus:border-teal-400 rounded-xl text-sm outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300">ประเภทหน่วยงาน (Organization Type)</label>
              <select
                value={orgType}
                onChange={(e) => setOrgType(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 focus:border-teal-400 rounded-xl text-sm outline-none"
              >
                {ORG_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300">ห้องประชุมประจำ (Meeting Room)</label>
              <input
                type="text"
                value={settings.venue.room}
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, venue: { ...prev.venue, room: e.target.value } }))
                }
                placeholder="เช่น ห้องประชุมใหญ่ / ห้องประชุมชั้น ๒"
                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 focus:border-teal-400 rounded-xl text-sm outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300">อาคาร (Building)</label>
              <input
                type="text"
                value={settings.venue.building}
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, venue: { ...prev.venue, building: e.target.value } }))
                }
                placeholder="เช่น อาคารอำนวยการ"
                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 focus:border-teal-400 rounded-xl text-sm outline-none"
              />
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <label className="text-xs font-semibold text-slate-300">ที่ตั้ง / จังหวัด (Location / Province)</label>
              <input
                type="text"
                value={settings.venue.province}
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, venue: { ...prev.venue, province: e.target.value } }))
                }
                placeholder="เช่น อ.เมือง จ.สุรินทร์"
                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 focus:border-teal-400 rounded-xl text-sm outline-none"
              />
            </div>
          </div>

          {/* ตัวเลือกเลขไทยและฟอนต์ */}
          <div className="pt-3 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.use_thai_numerals}
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, use_thai_numerals: e.target.checked }))
                }
                className="w-5 h-5 accent-teal-500 rounded"
              />
              <div>
                <div className="text-sm font-bold text-white">ใช้ตัวเลขไทย (๑ ๒ ๓) ในรายงานการประชุม</div>
                <div className="text-xs text-slate-400">แสดงผลและส่งออกด้วยฟอนต์ TH Sarabun IT๙ ตามระเบียบงานสารบรรณ</div>
              </div>
            </label>

            <select
              value={settings.font_family}
              onChange={(e) =>
                setSettings((prev) => ({
                  ...prev,
                  font_family: e.target.value as 'TH Sarabun IT๙' | 'TH Sarabun New',
                }))
              }
              className="px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs font-semibold text-teal-300 outline-none"
            >
              <option value="TH Sarabun IT๙">ฟอนต์ TH Sarabun IT๙ (แนะนำ)</option>
              <option value="TH Sarabun New">ฟอนต์ TH Sarabun New</option>
            </select>
          </div>
        </section>

        {/* ส่วนที่ 2: ประธานที่ประชุม และผู้ลงนามท้ายรายงาน (Default) */}
        <section className="bg-slate-900/70 border border-slate-800 rounded-2xl p-6 space-y-5">
          <h2 className="text-base font-bold text-teal-400 flex items-center gap-2">
            <UserCheck size={18} /> 2. ประธานที่ประชุม และผู้ลงนามท้ายรายงาน (ค่าเริ่มต้น)
          </h2>

          {/* ประธานเริ่มต้น */}
          <div className="p-4 bg-slate-950/70 border border-slate-800 rounded-xl space-y-3">
            <div className="text-xs font-bold text-amber-300">ประธานที่ประชุม (Default Chairperson)</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={settings.chairperson.name}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    chairperson: { ...prev.chairperson, name: e.target.value },
                  }))
                }
                placeholder="ชื่อ-สกุล (เช่น นายสมชาย ใจดี)"
                className="px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm outline-none"
              />
              <input
                type="text"
                value={settings.chairperson.position}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    chairperson: { ...prev.chairperson, position: e.target.value },
                  }))
                }
                placeholder="ตำแหน่ง (เช่น ประธานกรรมการ / ผู้อำนวยการ / นายกสมาคม)"
                className="px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm outline-none"
              />
            </div>
          </div>

          {/* ผู้ลงนามท้ายรายงาน 3 บล็อก */}
          {(
            [
              { key: 'recorder', label: 'ผู้จดบันทึก / ผู้พิมพ์รายงานการประชุม (เลขานุการ/ผู้ช่วยเลขานุการ)' },
              { key: 'reviewer_1', label: 'ผู้ตรวจรายงานการประชุม ท่านที่ 1 (เช่น เลขานุการ / หัวหน้าหน่วยงาน)' },
              { key: 'reviewer_2', label: 'ผู้ตรวจรายงานการประชุม ท่านที่ 2 (เช่น ประธานกรรมการ / นายกสมาคม)' },
            ] as const
          ).map(({ key, label }) => (
            <div key={key} className="p-4 bg-slate-950/70 border border-slate-800 rounded-xl space-y-3">
              <div className="text-xs font-bold text-slate-300">{label}</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={settings.signatories[key].name}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      signatories: {
                        ...prev.signatories,
                        [key]: { ...prev.signatories[key], name: e.target.value },
                      },
                    }))
                  }
                  placeholder="ชื่อ-สกุล"
                  className="px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm outline-none"
                />
                <input
                  type="text"
                  value={settings.signatories[key].position}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      signatories: {
                        ...prev.signatories,
                        [key]: { ...prev.signatories[key], position: e.target.value },
                      },
                    }))
                  }
                  placeholder="ตำแหน่ง"
                  className="px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm outline-none"
                />
                <input
                  type="text"
                  value={settings.signatories[key].role_label}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      signatories: {
                        ...prev.signatories,
                        [key]: { ...prev.signatories[key], role_label: e.target.value },
                      },
                    }))
                  }
                  placeholder="ข้อความกำกับใต้ชื่อ"
                  className="px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm outline-none"
                />
              </div>
            </div>
          ))}
        </section>

        {/* ส่วนที่ 3: ทะเบียนรายชื่อบุคลากร/คณะกรรมการ (Directory) */}
        <section className="bg-slate-900/70 border border-slate-800 rounded-2xl p-6 space-y-5">
          <div>
            <h2 className="text-base font-bold text-cyan-400 flex items-center gap-2">
              <Users size={18} /> 3. ทะเบียนรายชื่อคณะกรรมการ / บุคลากร ({settings.directory.length} คน)
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              ใช้สำหรับกดติ๊กเลือก "มาประชุม / ไม่มาประชุม / เข้าร่วมประชุม" ในหน้าสร้างการประชุม และส่งเป็นคำศัพท์ให้ AI สะกดชื่อแม่นยำ
            </p>
          </div>

          {/* ฟอร์มเพิ่มรายชื่อ */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <input
              type="text"
              value={newPersonName}
              onChange={(e) => setNewPersonName(e.target.value)}
              placeholder="คำนำหน้า ชื่อ-สกุล"
              className="sm:col-span-4 px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm outline-none"
            />
            <input
              type="text"
              value={newPersonPos}
              onChange={(e) => setNewPersonPos(e.target.value)}
              placeholder="ตำแหน่ง (เช่น กรรมการผู้ทรงคุณวุฒิ / รองผู้อำนวยการ)"
              className="sm:col-span-4 px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm outline-none"
            />
            <select
              value={newPersonGroup}
              onChange={(e) => setNewPersonGroup(e.target.value as 'attendee' | 'participant')}
              className="sm:col-span-2 px-2.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs outline-none"
            >
              <option value="attendee">ผู้มาประชุม (กรรมการ)</option>
              <option value="participant">ผู้เข้าร่วมประชุม</option>
            </select>
            <button
              type="button"
              onClick={handleAddPerson}
              className="sm:col-span-2 px-3 py-2 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold rounded-xl text-xs flex items-center justify-center gap-1"
            >
              <Plus size={16} /> เพิ่มชื่อ
            </button>
          </div>

          {/* ตารางรายชื่อ */}
          {settings.directory.length > 0 && (
            <div className="divide-y divide-slate-800 border border-slate-800 rounded-xl overflow-hidden">
              {settings.directory.map((person, index) => (
                <div
                  key={person.id}
                  className="flex items-center justify-between gap-3 px-4 py-2.5 bg-slate-950/60 text-sm"
                >
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-mono text-slate-500 w-5">{index + 1}.</span>
                    <div>
                      <span className="font-semibold text-white">{person.name}</span>
                      {person.position && (
                        <span className="text-xs text-slate-400 ml-2">({person.position})</span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`text-[11px] px-2 py-0.5 rounded-full ${
                        person.default_group === 'attendee'
                          ? 'bg-amber-500/15 text-amber-300'
                          : 'bg-cyan-500/15 text-cyan-300'
                      }`}
                    >
                      {person.default_group === 'attendee' ? 'องค์ประชุม' : 'ผู้เข้าร่วม'}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemovePerson(person.id)}
                      className="text-slate-500 hover:text-red-400 transition"
                      title="ลบรายชื่อ"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}