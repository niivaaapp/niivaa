"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { createClient } from '@/utils/supabase/client';
import { X, Download, Search, CheckSquare, Square, Loader2, Layers, BookUser } from 'lucide-react';

interface ImportAttendeesModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentEventId: string;
  existingNames: string[];
  onSuccess: () => void;
}

const normalizeName = (name: string) =>
  (name || '').trim().replace(/\s+/g, ' ').toLowerCase();

export default function ImportAttendeesModal({
  isOpen,
  onClose,
  currentEventId,
  existingNames,
  onSuccess
}: ImportAttendeesModalProps) {
  const supabase = createClient();

  const [activeTab, setActiveTab] = useState<'global' | 'events'>('global');

  // --- States: Global Profiles (สมุดพกส่วนตัว) ---
  const [globalProfiles, setGlobalProfiles] = useState<any[]>([]);
  const [personTypeFilter, setPersonTypeFilter] = useState<'all' | 'layperson' | 'monk'>('all');
  const [isLoadingGlobal, setIsLoadingGlobal] = useState(false);

  // --- States: Previous Events (งานเดิม) ---
  const [myEvents, setMyEvents] = useState<any[]>([]);
  const [selectedEventIds, setSelectedEventIds] = useState<string[]>([]);
  const [eventAttendees, setEventAttendees] = useState<any[]>([]);
  const [duplicateCollapsedCount, setDuplicateCollapsedCount] = useState<number>(0);
  const [isLoadingEvents, setIsLoadingEvents] = useState(false);
  const [isLoadingAttendees, setIsLoadingAttendees] = useState(false);

  // --- Shared States ---
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isImporting, setIsImporting] = useState(false);

  const existingNameSet = useMemo(
    () => new Set(existingNames.map(normalizeName)),
    [existingNames]
  );

  // รีเซ็ตเมื่อเปิด Modal หรือสลับแท็บ
  useEffect(() => {
    if (!isOpen) return;
    setSelectedKeys([]);
    setSearchQuery('');
  }, [isOpen, activeTab]);

  // 1. โหลดข้อมูลสมุดพกส่วนตัว (global_profiles) และรายชื่องานเดิม (events)
  useEffect(() => {
    if (!isOpen) return;
    const initLoad = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // โหลด Global Profiles เฉพาะของ user_id ตัวเอง
      setIsLoadingGlobal(true);
      const { data: gpData } = await supabase
        .from('global_profiles')
        .select('*')
        .eq('user_id', user.id)
        .order('updated_at', { ascending: false });

      if (gpData) {
        const mapped = gpData.map(gp => {
          const full = `${gp.first_name || ''} ${gp.last_name || ''}`.trim().replace(/\s+/g, ' ');
          return {
            _normKey: normalizeName(full),
            profile_id: gp.id,
            prefix: gp.prefix,
            fullname: full,
            position: gp.position,
            organization: gp.organization,
            bio_note: gp.bio_note,
            pronunciation_guide: gp.pronunciation_guide,
            attendee_type: gp.person_type === 'monk' ? 'monk' : 'vip',
            person_type: gp.person_type || 'layperson',
            guest_district: gp.district,
            guest_province: gp.province,
            contact_info: gp.phone_number,
            gender: gp.gender
          };
        });
        setGlobalProfiles(mapped);
      }
      setIsLoadingGlobal(false);

      // โหลดรายชื่องานเดิมของ user_id ตัวเอง
      setIsLoadingEvents(true);
      const { data: evtData } = await supabase
        .from('events')
        .select('id, title, event_date, category')
        .eq('user_id', user.id)
        .neq('id', currentEventId)
        .order('created_at', { ascending: false });

      if (evtData) setMyEvents(evtData);
      setIsLoadingEvents(false);
    };

    initLoad();
    setSelectedEventIds([]);
    setEventAttendees([]);
    setDuplicateCollapsedCount(0);
  }, [isOpen, currentEventId]);

  // 2. โหลดและยุบชื่อซ้ำเมื่อเลือกงานเดิม
  useEffect(() => {
    if (selectedEventIds.length === 0) {
      setEventAttendees([]);
      setDuplicateCollapsedCount(0);
      return;
    }

    const fetchAndDeduplicate = async () => {
      setIsLoadingAttendees(true);
      try {
        const { data } = await supabase
          .from('event_attendees')
          .select('id, event_id, prefix, fullname, position, organization, bio_note, attendee_type, profile_id, guest_district, guest_province, contact_info, gender, created_at')
          .in('event_id', selectedEventIds)
          .order('created_at', { ascending: false });

        if (data) {
          const map = new Map<string, any>();
          let collapsed = 0;

          for (const row of data) {
            const key = normalizeName(row.fullname);
            if (!key) continue;

            if (!map.has(key)) {
              map.set(key, { ...row, _normKey: key, _foundCount: 1 });
            } else {
              map.get(key)._foundCount += 1;
              collapsed += 1;
            }
          }
          setEventAttendees(Array.from(map.values()));
          setDuplicateCollapsedCount(collapsed);
        }
      } finally {
        setIsLoadingAttendees(false);
      }
    };

    fetchAndDeduplicate();
  }, [selectedEventIds]);

  // รายชื่อที่แสดงผลตามแท็บปัจจุบัน + คำค้นหา
  const currentList = useMemo(() => {
    const base = activeTab === 'global'
      ? globalProfiles.filter(gp => personTypeFilter === 'all' || gp.person_type === personTypeFilter)
      : eventAttendees;

    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter(a =>
      `${a.prefix || ''}${a.fullname} ${a.position || ''} ${a.organization || ''} ${a.pronunciation_guide || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [activeTab, globalProfiles, personTypeFilter, eventAttendees, searchQuery]);

  const toggleEvent = (evtId: string) => {
    setSelectedEventIds(prev =>
      prev.includes(evtId) ? prev.filter(id => id !== evtId) : [...prev, evtId]
    );
  };

  const toggleSelectPerson = (normKey: string) => {
    setSelectedKeys(prev =>
      prev.includes(normKey) ? prev.filter(k => k !== normKey) : [...prev, normKey]
    );
  };

  const handleSelectAllAvailable = () => {
    const availableKeys = currentList
      .filter(a => !existingNameSet.has(a._normKey))
      .map(a => a._normKey);

    const allSelected = availableKeys.length > 0 && availableKeys.every(k => selectedKeys.includes(k));
    if (allSelected) {
      setSelectedKeys(prev => prev.filter(k => !availableKeys.includes(k)));
    } else {
      setSelectedKeys(Array.from(new Set([...selectedKeys, ...availableKeys])));
    }
  };

  // 3. บันทึกลง event_attendees แบบ Unique
  const handleConfirmImport = async () => {
    if (selectedKeys.length === 0) return;
    setIsImporting(true);
    try {
      const sourcePool = activeTab === 'global' ? globalProfiles : eventAttendees;
      const insertedKeys = new Set<string>(existingNameSet);
      const rowsToInsert: any[] = [];

      for (const a of sourcePool) {
        if (!selectedKeys.includes(a._normKey)) continue;
        if (insertedKeys.has(a._normKey)) continue;

        insertedKeys.add(a._normKey);
        rowsToInsert.push({
          event_id: currentEventId,
          attendee_type: a.attendee_type || 'vip',
          prefix: a.prefix,
          fullname: a.fullname.trim().replace(/\s+/g, ' '),
          position: a.position,
          organization: a.organization,
          bio_note: a.bio_note,
          profile_id: a.profile_id || null,
          guest_district: a.guest_district,
          guest_province: a.guest_province,
          contact_info: a.contact_info,
          gender: a.gender,
          status: 'pending',
          is_present: false
        });
      }

      if (rowsToInsert.length === 0) {
        alert('รายชื่อที่เลือกทั้งหมดมีอยู่ในงานนี้แล้ว');
        return;
      }

      const { error } = await supabase.from('event_attendees').insert(rowsToInsert);
      if (error) {
        alert(`นำเข้าไม่สำเร็จ: ${error.message}`);
        return;
      }

      alert(`✅ นำเข้ารายชื่อไม่ซ้ำสำเร็จ ${rowsToInsert.length} รายชื่อ`);
      onSuccess();
      onClose();
    } finally {
      setIsImporting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#0f172a] border border-cyan-500/30 rounded-3xl w-full max-w-2xl max-h-[88vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-black/30 border-b border-white/10 flex justify-between items-center">
          <h3 className="font-black text-base text-cyan-400 flex items-center gap-2">
            <Download size={18} /> นำเข้ารายชื่อเข้าสู่งาน (กรองชื่อซ้ำอัตโนมัติ)
          </h3>
          <button onClick={onClose} className="text-slate-400 hover:text-white p-1">
            <X size={20} />
          </button>
        </div>

        {/* Source Tabs */}
        <div className="px-5 pt-4 flex gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('global')}
            className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-2 border transition-all ${
              activeTab === 'global'
                ? 'bg-amber-500/20 border-amber-400 text-amber-300 shadow-sm'
                : 'bg-black/40 border-white/10 text-slate-400 hover:text-white'
            }`}
          >
            <BookUser size={15} /> สมุดพกส่วนตัว ({globalProfiles.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('events')}
            className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-2 border transition-all ${
              activeTab === 'events'
                ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300 shadow-sm'
                : 'bg-black/40 border-white/10 text-slate-400 hover:text-white'
            }`}
          >
            <Layers size={15} /> ดึงจากงานเดิม ({myEvents.length} งาน)
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto flex-1 custom-scrollbar">
          {/* แท็บงานเดิม: เลือกงานต้นทาง */}
          {activeTab === 'events' && (
            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="text-xs text-slate-400 font-bold">
                  เลือกงานเดิม (ติ๊กได้มากกว่า 1 งาน)
                </label>
                {duplicateCollapsedCount > 0 && (
                  <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-bold">
                    ✨ ยุบชื่อซ้ำข้ามงานออกแล้ว {duplicateCollapsedCount} รายการ
                  </span>
                )}
              </div>
              {isLoadingEvents ? (
                <div className="text-xs text-slate-400 flex items-center gap-2 py-2">
                  <Loader2 size={14} className="animate-spin" /> กำลังโหลดรายชื่องาน...
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-32 overflow-y-auto pr-1 custom-scrollbar">
                  {myEvents.map(evt => {
                    const isPicked = selectedEventIds.includes(evt.id);
                    return (
                      <button
                        key={evt.id}
                        type="button"
                        onClick={() => toggleEvent(evt.id)}
                        className={`p-2.5 rounded-xl border text-left transition-all flex items-start gap-2 ${
                          isPicked
                            ? 'bg-cyan-950/40 border-cyan-400/70 text-white'
                            : 'bg-black/40 border-white/10 text-slate-400 hover:border-white/25'
                        }`}
                      >
                        {isPicked ? <CheckSquare size={15} className="text-cyan-400 shrink-0 mt-0.5" /> : <Square size={15} className="text-slate-600 shrink-0 mt-0.5" />}
                        <div className="min-w-0">
                          <div className="text-xs font-bold truncate">{evt.title || 'ไม่มีชื่องาน'}</div>
                          <div className="text-[10px] opacity-70">
                            {evt.event_date ? new Date(evt.event_date).toLocaleDateString('th-TH') : 'ไม่ระบุวันที่'}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* แท็บสมุดพกส่วนตัว: ตัวกรองประเภทบุคคล */}
          {activeTab === 'global' && (
            <div className="flex gap-1.5 text-[11px] font-bold">
              {[
                { id: 'all', label: 'ทั้งหมด' },
                { id: 'layperson', label: 'บุคคลทั่วไป / VIP' },
                { id: 'monk', label: 'พระสงฆ์' }
              ].map(t => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setPersonTypeFilter(t.id as any)}
                  className={`px-3 py-1.5 rounded-lg border transition-all ${
                    personTypeFilter === t.id
                      ? 'bg-amber-500 text-black border-amber-400'
                      : 'bg-black/40 text-slate-400 border-white/10 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}

          {/* ช่องค้นหา + ปุ่มเลือกทั้งหมด */}
          {(activeTab === 'global' || selectedEventIds.length > 0) && (
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="ค้นหาชื่อ, ตำแหน่ง, หน่วยงาน, คำอ่าน..."
                    className="w-full bg-black border border-white/10 rounded-xl pl-9 pr-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleSelectAllAvailable}
                  className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-cyan-300 rounded-xl text-xs font-bold whitespace-nowrap border border-white/10"
                >
                  เลือกทั้งหมด (ที่ไม่ซ้ำ)
                </button>
              </div>

              {(activeTab === 'global' ? isLoadingGlobal : isLoadingAttendees) ? (
                <div className="py-10 text-center text-slate-400 text-xs flex flex-col items-center gap-2">
                  <Loader2 size={24} className="animate-spin text-cyan-400" />
                  กำลังโหลดรายชื่อ...
                </div>
              ) : currentList.length === 0 ? (
                <div className="py-10 text-center text-slate-500 text-xs bg-black/30 rounded-2xl border border-white/5">
                  ไม่พบรายชื่อที่ตรงเงื่อนไข
                </div>
              ) : (
                <div className="space-y-1.5 max-h-[36vh] overflow-y-auto pr-1 custom-scrollbar">
                  {currentList.map(att => {
                    const alreadyInCurrent = existingNameSet.has(att._normKey);
                    const checked = selectedKeys.includes(att._normKey);

                    return (
                      <div
                        key={att._normKey}
                        onClick={() => !alreadyInCurrent && toggleSelectPerson(att._normKey)}
                        className={`p-3 rounded-xl border flex items-center justify-between gap-3 transition-all ${
                          alreadyInCurrent
                            ? 'bg-black/20 border-white/5 opacity-45 cursor-not-allowed'
                            : checked
                              ? 'bg-cyan-950/40 border-cyan-500/60 cursor-pointer'
                              : 'bg-black/40 border-white/10 hover:border-white/25 cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {alreadyInCurrent ? (
                            <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-400 font-bold shrink-0">มีแล้ว</span>
                          ) : checked ? (
                            <CheckSquare size={18} className="text-cyan-400 shrink-0" />
                          ) : (
                            <Square size={18} className="text-slate-600 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate flex items-center gap-2">
                              <span>{att.prefix}{att.fullname}</span>
                              {att.pronunciation_guide && (
                                <span className="text-[10px] text-amber-300/80 font-normal">({att.pronunciation_guide})</span>
                              )}
                              {att._foundCount > 1 && (
                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold">
                                  ซ้ำ {att._foundCount} งาน
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">
                              {att.position || '-'} {att.organization ? `• ${att.organization}` : ''}
                            </div>
                          </div>
                        </div>
                        <span className="text-[10px] px-2 py-0.5 rounded bg-white/5 text-slate-400 uppercase shrink-0">
                          {att.attendee_type}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-black/30 border-t border-white/10 flex justify-between items-center gap-3">
          <span className="text-xs text-slate-400">
            พร้อมนำเข้า <strong className="text-cyan-400">{selectedKeys.length}</strong> รายชื่อ (Unique)
          </span>
          <div className="flex gap-2">
            <button onClick={onClose} className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold">
              ยกเลิก
            </button>
            <button
              onClick={handleConfirmImport}
              disabled={selectedKeys.length === 0 || isImporting}
              className="px-5 py-2 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-white rounded-xl text-xs font-black flex items-center gap-1.5"
            >
              {isImporting ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
              ยืนยันนำเข้า
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}