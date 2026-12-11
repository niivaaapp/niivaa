'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import {
    ArrowLeft, ArrowRight, Save, Building, CheckCircle2, AlertCircle,
    Sparkles, Users, ShieldCheck, Network, FolderKanban, Package, ChevronRight
} from 'lucide-react'
import { getSchoolSettings, saveSchoolSettings } from './actions'

// 🌟 การตั้งค่าคำศัพท์และตัวอย่างตามสังกัด (Dynamic Labels & Placeholders)
type AffiliationType = 'OBEC' | 'OVEC' | 'LAO' | 'PRIVATE' | 'DOLE';

const AFFILIATION_CONFIGS: Record<AffiliationType, {
    label: string;
    nameLabel: string;
    namePlaceholder: string;
    areaLabel: string;
    areaPlaceholder: string;
    directorLabel: string;
    docPlaceholder: string;
}> = {
    OBEC: {
        label: 'สพฐ. (สำนักงานคณะกรรมการการศึกษาขั้นพื้นฐาน)',
        nameLabel: 'ชื่อสถานศึกษา (ระบุชื่อเต็ม)',
        namePlaceholder: 'เช่น โรงเรียนสุรวิทยาคาร',
        areaLabel: 'สำนักงานเขตพื้นที่การศึกษาที่สังกัด',
        areaPlaceholder: 'เช่น สพม.สุรินทร์ หรือ สพป.สุรินทร์ เขต 1',
        directorLabel: 'ชื่อ-สกุล ผู้อำนวยการโรงเรียน',
        docPlaceholder: 'เช่น ศธ 04296.01/',
    },
    OVEC: {
        label: 'อาชีวศึกษา (สอศ. / วิทยาลัยเทคนิค / วิทยาลัยการอาชีพ)',
        nameLabel: 'ชื่อสถานศึกษา (ระบุชื่อเต็ม)',
        namePlaceholder: 'เช่น วิทยาลัยเทคนิคสุรินทร์',
        areaLabel: 'อาชีวศึกษาจังหวัด (อศจ.) / สถาบันการอาชีวศึกษา',
        areaPlaceholder: 'เช่น อาชีวศึกษาจังหวัดสุรินทร์',
        directorLabel: 'ชื่อ-สกุล ผู้อำนวยการวิทยาลัย',
        docPlaceholder: 'เช่น ศธ 0632.01/',
    },
    LAO: {
        label: 'อปท. (อบจ. / เทศบาล / อบต.)',
        nameLabel: 'ชื่อสถานศึกษา (ระบุชื่อเต็ม)',
        namePlaceholder: 'เช่น โรงเรียนเทศบาล 1',
        areaLabel: 'องค์กรปกครองส่วนท้องถิ่นที่สังกัด',
        areaPlaceholder: 'เช่น เทศบาลเมืองสุรินทร์ หรือ อบจ.สุรินทร์',
        directorLabel: 'ชื่อ-สกุล ผู้อำนวยการสถานศึกษา',
        docPlaceholder: 'เช่น สร 52002.01/',
    },
    PRIVATE: {
        label: 'เอกชน (สช. / สำนักงานคณะกรรมการส่งเสริมการศึกษาเอกชน)',
        nameLabel: 'ชื่อสถานศึกษา (ระบุชื่อเต็ม)',
        namePlaceholder: 'เช่น โรงเรียนเอกชน...',
        areaLabel: 'สำนักงานศึกษาธิการจังหวัด (ศธจ.) / สช.',
        areaPlaceholder: 'เช่น สำนักงานศึกษาธิการจังหวัดสุรินทร์',
        directorLabel: 'ชื่อ-สกุล ผู้อำนวยการ / ผู้รับใบอนุญาต',
        docPlaceholder: 'เช่น รร.001/',
    },
    DOLE: {
        label: 'ศูนย์ส่งเสริมการเรียนรู้ระดับอำเภอ (สกร. / กศน. เดิม)',
        nameLabel: 'ชื่อสถานศึกษา (ระบุชื่อเต็ม)',
        namePlaceholder: 'เช่น ศูนย์ส่งเสริมการเรียนรู้ระดับอำเภอเมืองสุรินทร์',
        areaLabel: 'สำนักงานส่งเสริมการเรียนรู้ประจำจังหวัด (สกร.จังหวัด)',
        areaPlaceholder: 'เช่น สำนักงาน สกร.ประจำจังหวัดสุรินทร์',
        directorLabel: 'ชื่อ-สกุล ผู้อำนวยการ สกร.ระดับอำเภอ',
        docPlaceholder: 'เช่น ศธ 070xx.xx/',
    },
};

export default function SchoolSettings() {
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [isFirstSetup, setIsFirstSetup] = useState(false);
    const [status, setStatus] = useState<{ type: 'success' | 'error' | null, message: string }>({ type: null, message: '' });
    const [formData, setFormData] = useState({
        affiliation_type: 'OBEC' as AffiliationType,
        school_name: '',
        school_code: '',
        director_name: '',
        official_doc_prefix: '',
        district: '',
        province: '',
        educational_service_area: '',
        current_academic_year: '2569',
        current_term: '1'
    });

    const currentConfig = AFFILIATION_CONFIGS[formData.affiliation_type] || AFFILIATION_CONFIGS.OBEC;

    // 🌟 รายการตั้งค่าและนำเข้าข้อมูลที่จำเป็น (เรียงตามลำดับความสัมพันธ์ของข้อมูล)
    const setupSteps = [
        {
            step: 1,
            title: 'นำเข้าข้อมูลกลุ่มบริหาร / ฝ่าย และงานย่อย',
            desc: 'กำหนดโครงสร้างการบริหารงานตามสังกัด เพื่อใช้อ้างอิงในระบบเอกสารและโครงการ',
            href: '/smartschool/settings/departments/import',
            icon: Network,
            color: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/30',
            optional: false,
        },
        {
            step: 2,
            title: 'นำเข้าข้อมูลบุคลากร (HR)',
            desc: 'นำเข้ารายชื่อผู้บริหาร ครู และบุคลากรทางการศึกษาของหน่วยงาน',
            href: '/smartschool/hr/import',
            icon: Users,
            color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30',
            optional: false,
        },
        {
            step: 3,
            title: 'จัดการสิทธิ์ของสมาชิกในหน่วยงาน',
            desc: 'กำหนดบทบาทและสิทธิ์การเข้าถึง (เช่น ผู้บริหาร, เจ้าหน้าที่พัสดุ, การเงิน, ครูผู้สอน)',
            href: '/smartschool/users',
            icon: ShieldCheck,
            color: 'text-purple-400 bg-purple-500/10 border-purple-500/30',
            optional: false,
        },
        {
            step: 4,
            title: 'นำเข้าข้อมูลโครงการ/กิจกรรม ตามแผนปฏิบัติการประจำปี',
            desc: 'นำเข้าแผนงาน โครงการ และงบประมาณประจำปีเพื่อเชื่อมโยงกับการขออนุมัติและจัดซื้อจัดจ้าง',
            href: '/smartschool/planning/projects/import',
            icon: FolderKanban,
            color: 'text-amber-400 bg-amber-500/10 border-amber-500/30',
            optional: false,
        },
        {
            step: 5,
            title: 'นำเข้ารายการพัสดุเพื่อเป็นคลังข้อมูลของหน่วยงาน',
            desc: 'นำเข้าบัญชีวัสดุ/ครุภัณฑ์กลาง เพื่อความสะดวกรวดเร็วในการออกใบเบิกและจัดซื้อ',
            href: '/smartschool/procurement/materials/import',
            icon: Package,
            color: 'text-blue-400 bg-blue-500/10 border-blue-500/30',
            optional: true,
        },
    ];

    useEffect(() => {
        async function loadData() {
            const data = await getSchoolSettings();
            if (data && data.school_name) {
                setFormData({
                    affiliation_type: (data.affiliation_type as AffiliationType) || 'OBEC',
                    school_name: data.school_name || '',
                    school_code: data.school_code || '',
                    director_name: data.director_name || '',
                    official_doc_prefix: data.official_doc_prefix || '',
                    district: data.district || '',
                    province: data.province || '',
                    educational_service_area: data.educational_service_area || '',
                    current_academic_year: data.current_academic_year || '2569',
                    current_term: data.current_term || '1'
                });
                setIsFirstSetup(false);
            } else {
                setIsFirstSetup(true);
            }
            setIsLoading(false);
        }
        loadData();
    }, []);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
    }

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setIsSaving(true);
        setStatus({ type: null, message: '' });

        const data = new FormData();
        Object.entries(formData).forEach(([key, value]) => data.append(key, value));

        const result = await saveSchoolSettings(data);
        setStatus({
            type: result.success ? 'success' : 'error',
            message: result.success
                ? `${result.message} ท่านสามารถนำเข้าข้อมูลที่จำเป็นด้านล่างต่อ หรือเข้าสู่แดชบอร์ดหลักได้ทันที`
                : result.message
        });
        if (result.success) setIsFirstSetup(false);
        setIsSaving(false);
    }

    if (isLoading) {
        return <div className="p-8 text-white">กำลังโหลดข้อมูล...</div>;
    }

    return (
        <div className="p-6 md:p-8 max-w-4xl mx-auto w-full font-sans text-white space-y-8">
            {/* HEADER */}
            <header className="flex flex-col-reverse md:flex-row justify-between items-start md:items-center gap-6 border-b border-[#0D9488]/30 pb-6">
                <div className="space-y-3">
                    {!isFirstSetup && (
                        <Link
                            href="/smartschool"
                            className="inline-flex items-center gap-2 text-gray-400 hover:text-white transition-colors text-xs bg-gray-800/60 hover:bg-gray-800 px-3.5 py-1.5 rounded-lg border border-gray-700"
                        >
                            <ArrowLeft className="w-3.5 h-3.5" /> กลับแดชบอร์ดหลัก
                        </Link>
                    )}
                    <div>
                        <h1 className="text-2xl md:text-3xl font-black text-white tracking-wide">ตั้งค่าสถานศึกษา</h1>
                        <p className="text-xs text-[#0D9488] tracking-widest font-semibold mt-1 uppercase">
                            NiiVaa SmartSchool Configuration
                        </p>
                    </div>
                </div>

                {/* 🌟 โลโก้แนวนอนขนาดใหญ่ แบบโปร่งใส ไม่มีกรอบ */}
                <div className="self-end md:self-center relative w-56 h-16 md:w-72 md:h-20 shrink-0">
                    <Image
                        src="/niivaa_SmartSchool.png"
                        alt="NiiVaa SmartSchool Logo"
                        fill
                        className="object-contain drop-shadow-[0_0_12px_rgba(20,184,166,0.45)]"
                        unoptimized
                    />
                </div>
            </header>

            {/* ป้ายแนะนำสำหรับการตั้งค่าครั้งแรก */}
            {isFirstSetup && (
                <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-4 flex items-center gap-3 text-sm text-emerald-300">
                    <Sparkles className="w-5 h-5 shrink-0 text-emerald-400" />
                    <p>
                        <strong>เริ่มต้นใช้งานครั้งแรก:</strong> กรุณาเลือกสังกัดและกรอกข้อมูลพื้นฐานของสถานศึกษา จากนั้นสามารถนำเข้าข้อมูลที่จำเป็นด้านล่างก่อนเริ่มใช้งานจริง
                    </p>
                </div>
            )}

            {/* ส่วนที่ 1: ฟอร์มข้อมูลพื้นฐานสถานศึกษา */}
            <form onSubmit={handleSubmit} className="bg-[#111A2E] border border-gray-800 rounded-2xl p-6 md:p-8 shadow-lg relative overflow-hidden">
                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-teal-500 to-[#0D9488]"></div>

                <div className="flex items-center gap-3 mb-6">
                    <div className="p-2.5 bg-teal-500/10 rounded-xl text-teal-400">
                        <Building className="w-6 h-6" />
                    </div>
                    <h2 className="text-lg font-bold text-white">1. ข้อมูลพื้นฐานสถานศึกษา</h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                    {/* 🌟 ตัวเลือกสังกัด */}
                    <div className="col-span-1 md:col-span-2">
                        <label className="block text-sm font-medium text-teal-300 mb-2">
                            สังกัดสถานศึกษา <span className="text-red-500">*</span>
                        </label>
                        <select
                            name="affiliation_type"
                            value={formData.affiliation_type}
                            onChange={handleChange}
                            className="w-full bg-[#0B1325] border border-teal-500/40 rounded-xl px-4 py-3 text-white font-medium focus:outline-none focus:border-teal-400 focus:ring-1 focus:ring-teal-400 transition-colors"
                        >
                            {Object.entries(AFFILIATION_CONFIGS).map(([key, cfg]) => (
                                <option key={key} value={key}>{cfg.label}</option>
                            ))}
                        </select>
                    </div>

                    <div className="col-span-1 md:col-span-2">
                        <label className="block text-sm font-medium text-gray-400 mb-2">
                            {currentConfig.nameLabel} <span className="text-red-500">*</span>
                        </label>
                        <input
                            type="text"
                            name="school_name"
                            required
                            value={formData.school_name}
                            onChange={handleChange}
                            className="w-full bg-[#0B1325] border border-gray-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500 transition-colors"
                            placeholder={currentConfig.namePlaceholder}
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-400 mb-2">รหัสสถานศึกษา 10 หลัก</label>
                        <input
                            type="text"
                            name="school_code"
                            maxLength={10}
                            value={formData.school_code}
                            onChange={handleChange}
                            className="w-full bg-[#0B1325] border border-gray-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-teal-500"
                            placeholder="เช่น 1032xxxxxx"
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-400 mb-2">เลขที่หนังสือออกของสถานศึกษา</label>
                        <input
                            type="text"
                            name="official_doc_prefix"
                            value={formData.official_doc_prefix}
                            onChange={handleChange}
                            className="w-full bg-[#0B1325] border border-gray-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-teal-500"
                            placeholder={currentConfig.docPlaceholder}
                        />
                    </div>

                    <div className="col-span-1 md:col-span-2">
                        <label className="block text-sm font-medium text-gray-400 mb-2">{currentConfig.directorLabel}</label>
                        <input
                            type="text"
                            name="director_name"
                            value={formData.director_name}
                            onChange={handleChange}
                            className="w-full bg-[#0B1325] border border-gray-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-teal-500"
                            placeholder="ใช้สำหรับดึงไปใส่บล็อกลายเซ็นท้ายเอกสารอัตโนมัติ"
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-400 mb-2">อำเภอ</label>
                        <input
                            type="text"
                            name="district"
                            value={formData.district}
                            onChange={handleChange}
                            className="w-full bg-[#0B1325] border border-gray-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-teal-500"
                            placeholder="เช่น เมืองสุรินทร์"
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-400 mb-2">จังหวัด</label>
                        <input
                            type="text"
                            name="province"
                            value={formData.province}
                            onChange={handleChange}
                            className="w-full bg-[#0B1325] border border-gray-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-teal-500"
                            placeholder="เช่น สุรินทร์"
                        />
                    </div>

                    <div className="col-span-1 md:col-span-2">
                        <label className="block text-sm font-medium text-gray-400 mb-2">{currentConfig.areaLabel}</label>
                        <input
                            type="text"
                            name="educational_service_area"
                            value={formData.educational_service_area}
                            onChange={handleChange}
                            className="w-full bg-[#0B1325] border border-gray-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-teal-500"
                            placeholder={currentConfig.areaPlaceholder}
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-400 mb-2">ปีการศึกษาปัจจุบัน</label>
                        <input
                            type="number"
                            name="current_academic_year"
                            required
                            value={formData.current_academic_year}
                            onChange={handleChange}
                            className="w-full bg-[#0B1325] border border-gray-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-teal-500"
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-400 mb-2">ภาคเรียนปัจจุบัน</label>
                        <select
                            name="current_term"
                            value={formData.current_term}
                            onChange={handleChange}
                            className="w-full bg-[#0B1325] border border-gray-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-teal-500"
                        >
                            <option value="1">ภาคเรียนที่ 1</option>
                            <option value="2">ภาคเรียนที่ 2</option>
                        </select>
                    </div>
                </div>

                {status.type === 'success' && (
                    <div className="mb-6 bg-[#10B981]/10 border border-[#10B981]/30 rounded-xl p-4 flex gap-3 text-sm text-[#10B981]">
                        <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                        <p>{status.message}</p>
                    </div>
                )}
                {status.type === 'error' && (
                    <div className="mb-6 bg-red-500/10 border border-red-500/30 rounded-xl p-4 flex gap-3 text-sm text-red-400">
                        <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                        <p>{status.message}</p>
                    </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-gray-800">
                    {!isFirstSetup && (
                        <Link
                            href="/smartschool"
                            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold text-gray-300 hover:text-white bg-gray-800/60 hover:bg-gray-800 border border-gray-700 transition-all"
                        >
                            เข้าสู่แดชบอร์ดหลัก <ArrowRight className="w-4 h-4" />
                        </Link>
                    )}
                    <button
                        type="submit"
                        disabled={isSaving || !formData.school_name}
                        className="flex items-center gap-2 bg-gradient-to-r from-teal-600 to-emerald-600 border-2 border-transparent hover:border-white disabled:opacity-50 text-white px-8 py-3 rounded-xl font-bold shadow-lg transition-all"
                    >
                        <Save className="w-5 h-5" />
                        {isSaving ? 'กำลังบันทึก...' : 'บันทึกข้อมูลสถานศึกษา'}
                    </button>
                </div>
            </form>

            {/* ส่วนที่ 2: ศูนย์นำเข้าข้อมูลและตั้งค่าที่จำเป็นก่อนเริ่มใช้งาน */}
            <section className="bg-[#111A2E] border border-gray-800 rounded-2xl p-6 md:p-8 shadow-lg">
                <div className="mb-6">
                    <h2 className="text-lg font-bold text-white">2. เตรียมข้อมูลและสิทธิ์ที่จำเป็นก่อนเริ่มใช้งาน</h2>
                    <p className="text-xs text-gray-400 mt-1">
                        แนะนำให้ดำเนินการตามลำดับ 1–5 เพื่อให้ข้อมูลโครงสร้าง บุคลากร และโครงการเชื่อมโยงกันอย่างสมบูรณ์
                    </p>
                </div>

                <div className="space-y-3">
                    {setupSteps.map((item) => {
                        const Icon = item.icon;
                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                className="group flex items-center justify-between gap-4 p-4 rounded-xl bg-[#0B1325]/80 hover:bg-[#0B1325] border border-gray-800 hover:border-teal-500/40 transition-all"
                            >
                                <div className="flex items-center gap-4 min-w-0">
                                    <div className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${item.color}`}>
                                        <Icon className="w-5 h-5" />
                                    </div>
                                    <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="text-[11px] font-black text-teal-400 uppercase tracking-wider">
                                                ขั้นที่ {item.step}
                                            </span>
                                            <h3 className="text-sm font-bold text-white group-hover:text-teal-300 transition-colors truncate">
                                                {item.title}
                                            </h3>
                                            {item.optional && (
                                                <span className="text-[10px] px-2 py-0.5 rounded-full bg-gray-800 text-gray-400 border border-gray-700">
                                                    ถ้ามี / ทำภายหลังได้
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-xs text-gray-400 mt-1 line-clamp-1">{item.desc}</p>
                                    </div>
                                </div>

                                <div className="flex items-center gap-1 text-xs font-semibold text-gray-400 group-hover:text-teal-400 shrink-0">
                                    <span className="hidden sm:inline">ไปจัดการ</span>
                                    <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                                </div>
                            </Link>
                        );
                    })}
                </div>
            </section>
        </div>
    )
}