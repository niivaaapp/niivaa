'use client'

import { useState, useEffect, useMemo, Suspense } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import {
    ArrowLeft, Upload, Printer, Users, UserCheck, Plus, Trash2,
    Save, FileSpreadsheet, Image as ImageIcon, CheckSquare, Search
} from 'lucide-react'
import {
    getAcademicOverviewData,
    importStudentsAndHomerooms,
    saveHomeroomAdvisors
} from '../actions'

function formatThaiDate(dateStr?: string): string {
    if (!dateStr) return '....................'
    const months = [
        'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
        'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
    ]
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return dateStr
    return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear() + 543}`
}

/** แยกชั้นและห้องอัตโนมัติ รองรับทั้งแยกคอลัมน์ ("ม.1", "1") และรวมคอลัมน์ ("ม.1/1") */
function parseGradeAndRoom(rawGrade: any, rawRoom: any): { grade_level: string; room_no: number } {
    const gStr = String(rawGrade || '').trim()
    const rStr = String(rawRoom || '').trim()

    if (gStr.includes('/')) {
        const [gPart, rPart] = gStr.split('/')
        return {
            grade_level: gPart.trim() || 'ม.1',
            room_no: parseInt(rPart, 10) || 1
        }
    }

    return {
        grade_level: gStr || 'ม.1',
        room_no: parseInt(rStr, 10) || 1
    }
}

function AcademicStudentsManagerContent() {
    const searchParams = useSearchParams()
    const initialTab = searchParams?.get('tab') === 'IMPORT' ? 'IMPORT' : 'PRINT'

    const [activeTab, setActiveTab] = useState<'PRINT' | 'IMPORT'>(initialTab)
    const [isLoading, setIsLoading] = useState(true)
    const [data, setData] = useState<any>(null)

    // ตัวกรองและโหมดรายชื่อ
    const [rosterMode, setRosterMode] = useState<'ROOM' | 'MIXED'>('ROOM')
    const [selectedGrade, setSelectedGrade] = useState<string>('')
    const [selectedRoom, setSelectedRoom] = useState<string>('')
    const [selectedGender, setSelectedGender] = useState<'ALL' | 'ชาย' | 'หญิง'>('ALL')

    // โหมดคละระดับชั้น / กิจกรรมชุมนุม
    const [mixedSearch, setMixedSearch] = useState('')
    const [pickedStudentIds, setPickedStudentIds] = useState<string[]>([])
    const [customListHeading, setCustomListHeading] = useState('รายชื่อนักเรียนเข้าร่วมกิจกรรมชุมนุม')

    // ตั้งค่าใบรายชื่อ A4
    const todayIso = new Date().toISOString().split('T')[0]
    const [showLogo, setShowLogo] = useState(true)
    const [customLogoUrl, setCustomLogoUrl] = useState('')
    const [academicYearText, setAcademicYearText] = useState('2569')

    // เรื่อง/หัวข้อสำหรับใช้รายชื่อ (เปิด/ปิดได้)
    const [includeTopicRow, setIncludeTopicRow] = useState(false)
    const [topicText, setTopicText] = useState('นักเรียนเข้าร่วมกิจกรรมวันเข้าพรรษา ณ วัด........................................')
    const [activityDate, setActivityDate] = useState(todayIso)
    const [appendDateToTopic, setAppendDateToTopic] = useState(true)

    // ครูที่ปรึกษา 2 คนในแถวเดียวกัน
    const [showAdvisorRow, setShowAdvisorRow] = useState(true)
    const [advisor1Name, setAdvisor1Name] = useState('')
    const [advisor1Phone, setAdvisor1Phone] = useState('')
    const [advisor2Name, setAdvisor2Name] = useState('')
    const [advisor2Phone, setAdvisor2Phone] = useState('')

    // ช่องคอลัมน์ว่างทางขวา (กำหนดจำนวนช่องและชื่อหัวคอลัมน์ได้)
    const [extraColCount, setExtraColCount] = useState<number>(3)
    const [extraColHeaders, setExtraColHeaders] = useState<string[]>(['ลงชื่อ', 'หมายเหตุ', ''])

    // ส่วนท้ายตาราง: เส้นประลงนาม 2 ลักษณะ
    const [signatureMode, setSignatureMode] = useState<'ADVISORS_PAIR' | 'CUSTOM_ROLE'>('ADVISORS_PAIR')
    const [customSignerCount, setCustomSignerCount] = useState<1 | 2>(1)
    const [signer1Role, setSigner1Role] = useState('ครูผู้สอนประจำวิชา')
    const [signer1Name, setSigner1Name] = useState('')
    const [signer2Role, setSigner2Role] = useState('ครูผู้ควบคุม')
    const [signer2Name, setSigner2Name] = useState('')

    // State สำหรับนำเข้า Excel
    const [parsedStudents, setParsedStudents] = useState<any[]>([])
    const [parsedHomerooms, setParsedHomerooms] = useState<any[]>([])
    const [replaceExisting, setReplaceExisting] = useState(false)
    const [isImporting, setIsImporting] = useState(false)

    // State ตั้งค่าครูที่ปรึกษาประจำห้อง
    const [hrEmp1, setHrEmp1] = useState('')
    const [hrPhone1, setHrPhone1] = useState('')
    const [hrEmp2, setHrEmp2] = useState('')
    const [hrPhone2, setHrPhone2] = useState('')
    const [isSavingHr, setIsSavingHr] = useState(false)

    const loadData = async () => {
        setIsLoading(true)
        const res = await getAcademicOverviewData()
        if (res.success && res.data) {
            setData(res.data)
            setAcademicYearText(res.data.school?.academicYear || '2569')
            if (res.data.school?.logoUrl) {
                setCustomLogoUrl(res.data.school.logoUrl)
            }
            const firstGrade = res.data.studentSummary?.gradeStats?.[0]?.gradeLevel || ''
            if (firstGrade && !selectedGrade) {
                setSelectedGrade(firstGrade)
                const roomsForFirst = (res.data.students || [])
                    .filter((s: any) => s.grade_level === firstGrade)
                    .map((s: any) => Number(s.room_no))
                const minRoom = roomsForFirst.length > 0 ? Math.min(...roomsForFirst) : 1
                setSelectedRoom(String(minRoom))
            }
        }
        setIsLoading(false)
    }

    useEffect(() => {
        loadData()
    }, [])

    const availableGrades: string[] = useMemo(
        () => (data?.studentSummary?.gradeStats || []).map((g: any) => g.gradeLevel),
        [data]
    )

    const availableRooms: number[] = useMemo(() => {
        const list = (data?.students || []).filter((s: any) => !selectedGrade || s.grade_level === selectedGrade)
        const set = new Set<number>(list.map((s: any) => Number(s.room_no) || 1))
        return Array.from(set).sort((a, b) => a - b)
    }, [data, selectedGrade])

    // ซิงก์ครูที่ปรึกษา 2 คนอัตโนมัติเมื่อเปลี่ยนชั้น/ห้อง
    useEffect(() => {
        if (!data?.homerooms || !selectedGrade || !selectedRoom || selectedRoom === 'ALL') return
        const hr = data.homerooms.find(
            (h: any) => h.grade_level === selectedGrade && Number(h.room_no) === Number(selectedRoom)
        )
        setAdvisor1Name(hr?.advisor_1_name || '')
        setAdvisor1Phone(hr?.advisor_1_phone || '')
        setAdvisor2Name(hr?.advisor_2_name || '')
        setAdvisor2Phone(hr?.advisor_2_phone || '')

        setHrEmp1(hr?.advisor_1_emp_code || '')
        setHrPhone1(hr?.advisor_1_phone || '')
        setHrEmp2(hr?.advisor_2_emp_code || '')
        setHrPhone2(hr?.advisor_2_phone || '')
    }, [data, selectedGrade, selectedRoom])

    // ปรับขนาด array หัวคอลัมน์ว่างเมื่อเปลี่ยนจำนวนช่อง
    const handleExtraColCountChange = (count: number) => {
        const safeCount = Math.max(0, Math.min(15, count))
        setExtraColCount(safeCount)
        setExtraColHeaders(prev => {
            const next = [...prev]
            while (next.length < safeCount) next.push('')
            return next.slice(0, safeCount)
        })
    }

    // รายชื่อนักเรียนที่จะแสดงและพิมพ์
    const displayStudents = useMemo(() => {
        const all = data?.students || []
        if (rosterMode === 'MIXED') {
            return all.filter((s: any) => {
                if (!pickedStudentIds.includes(s.id)) return false
                if (selectedGender !== 'ALL' && s.gender !== selectedGender) return false
                return true
            })
        }

        return all.filter((s: any) => {
            if (selectedGrade && selectedGrade !== 'ALL' && s.grade_level !== selectedGrade) return false
            if (selectedRoom && selectedRoom !== 'ALL' && Number(s.room_no) !== Number(selectedRoom)) return false
            if (selectedGender !== 'ALL' && s.gender !== selectedGender) return false
            return true
        })
    }, [data, rosterMode, pickedStudentIds, selectedGrade, selectedRoom, selectedGender])

    // แสดงคอลัมน์ "ห้อง" อัตโนมัติเมื่อพิมพ์คละชั้น/คละห้อง หรือเลือกทุกห้อง
    const showRoomColumn = rosterMode === 'MIXED' || selectedRoom === 'ALL' || selectedGrade === 'ALL'

    // อ่านไฟล์ Excel (.xlsx / .xls / .csv)
    const handleExcelFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (!file) return

        try {
            const XLSX = await import('xlsx')
            const buffer = await file.arrayBuffer()
            const workbook = XLSX.read(buffer, { type: 'array' })

            // ชีตที่ 1: รายชื่อนักเรียน
            const sheet1Name = workbook.SheetNames.find(n => n.includes('นักเรียน')) || workbook.SheetNames[0]
            const rawRows1 = XLSX.utils.sheet_to_json<any>(workbook.Sheets[sheet1Name], { defval: '' })

            const studentsParsed = rawRows1
                .map((row: any, idx: number) => {
                    const { grade_level, room_no } = parseGradeAndRoom(
                        row['ระดับชั้น'] ?? row['ชั้น'] ?? row['grade_level'],
                        row['ห้อง'] ?? row['room_no']
                    )
                    const prefix = String(row['คำนำหน้า'] ?? row['prefix'] ?? '').trim()
                    const firstName = String(row['ชื่อ'] ?? row['first_name'] ?? '').trim()
                    const lastName = String(row['สกุล'] ?? row['นามสกุล'] ?? row['last_name'] ?? '').trim()
                    let gender = String(row['เพศ'] ?? row['gender'] ?? '').trim()
                    if (!gender && prefix) {
                        gender = prefix.startsWith('เด็กชาย') || prefix.startsWith('นาย') ? 'ชาย' : 'หญิง'
                    }

                    return {
                        grade_level,
                        room_no,
                        seat_no: Number(row['เลขที่'] ?? row['ลำดับ'] ?? row['seat_no']) || idx + 1,
                        student_code: String(row['เลขประจำตัวนักเรียน'] ?? row['เลขประจำตัว'] ?? row['student_code'] ?? '').trim(),
                        prefix,
                        first_name: firstName,
                        last_name: lastName,
                        gender,
                        club_name: String(row['ชุมนุม'] ?? row['club_name'] ?? '').trim()
                    }
                })
                .filter(s => s.first_name !== '')

            setParsedStudents(studentsParsed)

            // ชีตที่ 2: ครูที่ปรึกษาประจำห้อง (ถ้ามี)
            const sheet2Name = workbook.SheetNames.find(n => n.includes('ที่ปรึกษา'))
            if (sheet2Name) {
                const rawRows2 = XLSX.utils.sheet_to_json<any>(workbook.Sheets[sheet2Name], { defval: '' })
                const hrParsed = rawRows2
                    .map((row: any) => {
                        const { grade_level, room_no } = parseGradeAndRoom(
                            row['ระดับชั้น'] ?? row['ชั้น'],
                            row['ห้อง']
                        )
                        return {
                            grade_level,
                            room_no,
                            advisor_1_emp_code: String(row['รหัสบุคลากร_1 (ถ้ามี)'] ?? row['รหัสบุคลากร_1'] ?? '').trim(),
                            advisor_1_name: String(row['ชื่อ-สกุล ครูที่ปรึกษาคนที่ 1'] ?? row['ครูที่ปรึกษา_1'] ?? '').trim(),
                            advisor_1_phone: String(row['เบอร์โทรศัพท์_1'] ?? row['เบอร์โทร_1'] ?? '').trim(),
                            advisor_2_emp_code: String(row['รหัสบุคลากร_2 (ถ้ามี)'] ?? row['รหัสบุคลากร_2'] ?? '').trim(),
                            advisor_2_name: String(row['ชื่อ-สกุล ครูที่ปรึกษาคนที่ 2'] ?? row['ครูที่ปรึกษา_2'] ?? '').trim(),
                            advisor_2_phone: String(row['เบอร์โทรศัพท์_2'] ?? row['เบอร์โทร_2'] ?? '').trim()
                        }
                    })
                    .filter(h => h.advisor_1_name || h.advisor_2_name)

                setParsedHomerooms(hrParsed)
            } else {
                setParsedHomerooms([])
            }
        } catch (err: any) {
            alert('ไม่สามารถอ่านไฟล์ Excel ได้ (ตรวจสอบว่าติดตั้งแพ็กเกจ xlsx แล้ว): ' + err.message)
        }
    }

    const handleConfirmImport = async () => {
        if (parsedStudents.length === 0) return
        setIsImporting(true)
        try {
            const res = await importStudentsAndHomerooms({
                academicYear: academicYearText,
                replaceExisting,
                students: parsedStudents,
                homerooms: parsedHomerooms
            })
            if (res.success) {
                alert(`นำเข้ารายชื่อนักเรียนสำเร็จ ${res.importedCount} คน`)
                setParsedStudents([])
                setParsedHomerooms([])
                setActiveTab('PRINT')
                await loadData()
            } else {
                alert('นำเข้าไม่สำเร็จ: ' + res.error)
            }
        } finally {
            setIsImporting(false)
        }
    }

    const handleSaveRoomAdvisors = async () => {
        if (!selectedGrade || !selectedRoom || selectedRoom === 'ALL') return
        setIsSavingHr(true)
        try {
            const emp1Obj = (data?.employees || []).find((e: any) => e.emp_code === hrEmp1)
            const emp2Obj = (data?.employees || []).find((e: any) => e.emp_code === hrEmp2)

            const name1 = emp1Obj
                ? `${emp1Obj.prefix || ''}${emp1Obj.first_name || ''} ${emp1Obj.last_name || ''}`.trim()
                : advisor1Name
            const name2 = emp2Obj
                ? `${emp2Obj.prefix || ''}${emp2Obj.first_name || ''} ${emp2Obj.last_name || ''}`.trim()
                : advisor2Name

            const res = await saveHomeroomAdvisors({
                academicYear: academicYearText,
                grade_level: selectedGrade,
                room_no: Number(selectedRoom),
                advisor_1_emp_code: hrEmp1,
                advisor_1_name: name1,
                advisor_1_phone: hrPhone1,
                advisor_2_emp_code: hrEmp2,
                advisor_2_name: name2,
                advisor_2_phone: hrPhone2
            })

            if (res.success) {
                alert(`บันทึกครูที่ปรึกษาห้อง ${selectedGrade}/${selectedRoom} เรียบร้อยแล้ว`)
                await loadData()
            } else {
                alert('บันทึกไม่สำเร็จ: ' + res.error)
            }
        } finally {
            setIsSavingHr(false)
        }
    }

    const handleLocalLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (!file) return
        const reader = new FileReader()
        reader.onload = () => {
            if (typeof reader.result === 'string') setCustomLogoUrl(reader.result)
        }
        reader.readAsDataURL(file)
    }

    if (isLoading && !data) {
        return (
            <div className="min-h-screen bg-[#0B1325] text-teal-300 flex items-center justify-center font-bold">
                กำลังโหลดฐานข้อมูลนักเรียน...
            </div>
        )
    }

    const schoolName = data?.school?.name || 'โรงเรียน........................................'

    return (
        <div className="p-4 md:p-6 max-w-[1520px] mx-auto text-white space-y-5 print:p-0 print:bg-white">
            {/* TOP HEADER (ซ่อนตอนพิมพ์) */}
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-teal-500/30 pb-4 print:hidden">
                <div>
                    <Link
                        href="/smartschool/academic"
                        className="inline-flex items-center gap-1.5 text-xs text-teal-300 hover:underline mb-1"
                    >
                        <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้าภาพรวมงานบริหารวิชาการ
                    </Link>
                    <h1 className="text-xl md:text-2xl font-black text-[#98FB98] flex items-center gap-2">
                        <Users className="w-6 h-6" /> ทะเบียนรายชื่อนักเรียน & พิมพ์ใบรายชื่อ A4
                    </h1>
                </div>

                {/* สลับ 2 แท็บหลัก */}
                <div className="flex flex-wrap items-center gap-2 text-xs">
                    <button
                        type="button"
                        onClick={() => setActiveTab('PRINT')}
                        className={`px-4 py-2 rounded-xl font-bold flex items-center gap-1.5 border transition ${
                            activeTab === 'PRINT'
                                ? 'bg-teal-600 border-teal-300 text-white shadow'
                                : 'bg-[#111A2E] border-gray-700 text-gray-300 hover:border-teal-500'
                        }`}
                    >
                        <Printer className="w-4 h-4" /> ตั้งค่าและพิมพ์ใบรายชื่อ A4
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('IMPORT')}
                        className={`px-4 py-2 rounded-xl font-bold flex items-center gap-1.5 border transition ${
                            activeTab === 'IMPORT'
                                ? 'bg-amber-600 border-amber-300 text-white shadow'
                                : 'bg-[#111A2E] border-gray-700 text-gray-300 hover:border-amber-500'
                        }`}
                    >
                        <Upload className="w-4 h-4" /> นำเข้า Excel & ตั้งค่าครูที่ปรึกษา
                    </button>
                </div>
            </header>

            {/* ======================================================================== */}
            {/* แท็บที่ 1: นำเข้า Excel & ตั้งค่าครูที่ปรึกษาประจำห้อง (2 คน/ห้อง)        */}
            {/* ======================================================================== */}
            {activeTab === 'IMPORT' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 print:hidden text-xs">
                    {/* กล่องซ้าย: นำเข้าไฟล์ Excel */}
                    <div className="lg:col-span-7 bg-[#111A2E] border border-teal-500/40 rounded-2xl p-6 space-y-4 shadow-xl">
                        <div className="flex items-center gap-2.5 text-base font-bold text-[#98FB98]">
                            <FileSpreadsheet className="w-5 h-5" /> 1. นำเข้ารายชื่อนักเรียนและครูที่ปรึกษาจากไฟล์ Excel (.xlsx)
                        </div>

                        <p className="text-gray-300 leading-relaxed">
                            รองรับไฟล์ต้นแบบ <code className="text-amber-300">NiiVaa_SmartSchool_Student_Import_Template.xlsx</code>{' '}
                            (อ่านทั้งชีต <strong>รายชื่อนักเรียน</strong> และชีต <strong>ครูที่ปรึกษาประจำห้อง</strong> พร้อมกันในครั้งเดียว)
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#0B1325] p-4 rounded-xl border border-gray-800">
                            <div>
                                <label className="text-gray-300 block mb-1 font-bold">ปีการศึกษาที่นำเข้า</label>
                                <input
                                    type="text"
                                    value={academicYearText}
                                    onChange={e => setAcademicYearText(e.target.value)}
                                    className="w-full bg-[#111A2E] border border-teal-500/50 rounded-lg px-3 py-2 text-white font-bold"
                                />
                            </div>
                            <div className="flex items-end">
                                <label className="inline-flex items-center gap-2 text-amber-200 cursor-pointer pb-2">
                                    <input
                                        type="checkbox"
                                        checked={replaceExisting}
                                        onChange={e => setReplaceExisting(e.target.checked)}
                                        className="accent-amber-400 w-4 h-4"
                                    />
                                    <span>ล้างรายชื่อเดิมของปีการศึกษานี้ก่อนนำเข้าใหม่</span>
                                </label>
                            </div>
                        </div>

                        <div className="border-2 border-dashed border-teal-500/50 rounded-xl p-6 text-center space-y-2 bg-[#0B1325]/60">
                            <Upload className="w-8 h-8 text-teal-400 mx-auto" />
                            <div className="font-bold text-white">เลือกไฟล์ Excel (.xlsx / .xls / .csv)</div>
                            <input
                                type="file"
                                accept=".xlsx,.xls,.csv"
                                onChange={handleExcelFileUpload}
                                className="mx-auto block text-gray-300 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-teal-600 file:text-white hover:file:bg-teal-500 cursor-pointer"
                            />
                        </div>

                        {parsedStudents.length > 0 && (
                            <div className="space-y-3 pt-2">
                                <div className="flex items-center justify-between bg-emerald-950/60 border border-emerald-500/40 rounded-xl p-3">
                                    <span className="font-bold text-[#98FB98]">
                                        พร้อมนำเข้า: นักเรียน {parsedStudents.length} คน
                                        {parsedHomerooms.length > 0 ? ` • ครูที่ปรึกษา ${parsedHomerooms.length} ห้อง` : ''}
                                    </span>
                                    <button
                                        type="button"
                                        disabled={isImporting}
                                        onClick={handleConfirmImport}
                                        className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 font-bold text-white shadow"
                                    >
                                        {isImporting ? 'กำลังนำเข้า...' : 'ยืนยันนำเข้าสู่ฐานข้อมูล'}
                                    </button>
                                </div>

                                <div className="max-h-64 overflow-y-auto border border-gray-800 rounded-xl">
                                    <table className="w-full text-left border-collapse">
                                        <thead className="bg-[#0B1325] text-teal-300 sticky top-0">
                                            <tr>
                                                <th className="p-2">ชั้น/ห้อง</th>
                                                <th className="p-2 text-center">เลขที่</th>
                                                <th className="p-2">รหัสประจำตัว</th>
                                                <th className="p-2">ชื่อ - สกุล</th>
                                                <th className="p-2 text-center">เพศ</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-800 bg-[#0B1325]/40">
                                            {parsedStudents.slice(0, 30).map((st, i) => (
                                                <tr key={i}>
                                                    <td className="p-2 font-bold text-cyan-300">{st.grade_level}/{st.room_no}</td>
                                                    <td className="p-2 text-center">{st.seat_no}</td>
                                                    <td className="p-2 font-mono">{st.student_code || '-'}</td>
                                                    <td className="p-2">{st.prefix}{st.first_name} {st.last_name}</td>
                                                    <td className="p-2 text-center">{st.gender}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* กล่องขวา: ตั้งค่าครูที่ปรึกษา 2 คนต่อห้องจากรายชื่อบุคลากร HR */}
                    <div className="lg:col-span-5 bg-[#111A2E] border border-amber-500/40 rounded-2xl p-6 space-y-4 shadow-xl">
                        <div className="flex items-center gap-2 text-base font-bold text-amber-300">
                            <UserCheck className="w-5 h-5" /> 2. ตั้งค่าครูที่ปรึกษาประจำห้อง (ห้องละ 2 คน)
                        </div>
                        <p className="text-gray-300">
                            เลือกห้องเรียนและระบุครูที่ปรึกษาคนที่ 1 และ 2 พร้อมหมายเลขโทรศัพท์ เพื่อดึงขึ้นหัวใบรายชื่อ A4 อัตโนมัติ
                        </p>

                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="text-gray-300 block mb-1">ระดับชั้น</label>
                                <select
                                    value={selectedGrade}
                                    onChange={e => setSelectedGrade(e.target.value)}
                                    className="w-full bg-[#0B1325] border border-gray-700 rounded-lg px-3 py-2 text-white font-bold"
                                >
                                    {availableGrades.map(g => (
                                        <option key={g} value={g}>{g}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="text-gray-300 block mb-1">ห้อง</label>
                                <select
                                    value={selectedRoom}
                                    onChange={e => setSelectedRoom(e.target.value)}
                                    className="w-full bg-[#0B1325] border border-gray-700 rounded-lg px-3 py-2 text-white font-bold"
                                >
                                    {availableRooms.map(r => (
                                        <option key={r} value={String(r)}>ห้อง {r}</option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        {/* ครูที่ปรึกษาคนที่ 1 */}
                        <div className="p-3.5 rounded-xl bg-[#0B1325] border border-gray-800 space-y-2">
                            <div className="font-bold text-[#98FB98]">ครูที่ปรึกษาคนที่ 1</div>
                            <select
                                value={hrEmp1}
                                onChange={e => {
                                    const code = e.target.value
                                    setHrEmp1(code)
                                    const emp = (data?.employees || []).find((x: any) => x.emp_code === code)
                                    if (emp) {
                                        setAdvisor1Name(`${emp.prefix || ''}${emp.first_name || ''} ${emp.last_name || ''}`.trim())
                                        if (emp.phone) setHrPhone1(emp.phone)
                                    }
                                }}
                                className="w-full bg-[#111A2E] border border-gray-700 rounded-lg px-2.5 py-1.5 text-white"
                            >
                                <option value="">-- เลือกจากรายชื่อครูในระบบ HR --</option>
                                {(data?.employees || []).map((emp: any) => (
                                    <option key={emp.emp_code} value={emp.emp_code}>
                                        {emp.prefix}{emp.first_name} {emp.last_name}
                                    </option>
                                ))}
                            </select>
                            <input
                                type="text"
                                value={hrPhone1}
                                onChange={e => setHrPhone1(e.target.value)}
                                placeholder="หมายเลขโทรศัพท์ครูที่ปรึกษาคนที่ 1"
                                className="w-full bg-[#111A2E] border border-gray-700 rounded-lg px-2.5 py-1.5 text-white"
                            />
                        </div>

                        {/* ครูที่ปรึกษาคนที่ 2 */}
                        <div className="p-3.5 rounded-xl bg-[#0B1325] border border-gray-800 space-y-2">
                            <div className="font-bold text-cyan-300">ครูที่ปรึกษาคนที่ 2</div>
                            <select
                                value={hrEmp2}
                                onChange={e => {
                                    const code = e.target.value
                                    setHrEmp2(code)
                                    const emp = (data?.employees || []).find((x: any) => x.emp_code === code)
                                    if (emp) {
                                        setAdvisor2Name(`${emp.prefix || ''}${emp.first_name || ''} ${emp.last_name || ''}`.trim())
                                        if (emp.phone) setHrPhone2(emp.phone)
                                    }
                                }}
                                className="w-full bg-[#111A2E] border border-gray-700 rounded-lg px-2.5 py-1.5 text-white"
                            >
                                <option value="">-- เลือกจากรายชื่อครูในระบบ HR --</option>
                                {(data?.employees || []).map((emp: any) => (
                                    <option key={emp.emp_code} value={emp.emp_code}>
                                        {emp.prefix}{emp.first_name} {emp.last_name}
                                    </option>
                                ))}
                            </select>
                            <input
                                type="text"
                                value={hrPhone2}
                                onChange={e => setHrPhone2(e.target.value)}
                                placeholder="หมายเลขโทรศัพท์ครูที่ปรึกษาคนที่ 2"
                                className="w-full bg-[#111A2E] border border-gray-700 rounded-lg px-2.5 py-1.5 text-white"
                            />
                        </div>

                        <button
                            type="button"
                            disabled={isSavingHr || !selectedGrade || !selectedRoom || selectedRoom === 'ALL'}
                            onClick={handleSaveRoomAdvisors}
                            className="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 font-bold text-white flex items-center justify-center gap-1.5 shadow"
                        >
                            <Save className="w-4 h-4" />
                            {isSavingHr ? 'กำลังบันทึก...' : 'บันทึกครูที่ปรึกษาประจำห้อง'}
                        </button>
                    </div>
                </div>
            )}

            {/* ======================================================================== */}
            {/* แท็บที่ 2: ตั้งค่า แก้ไข และพิมพ์ใบรายชื่อ A4 (ซ้ายตั้งค่า / ขวาพรีวิว A4)  */}
            {/* ======================================================================== */}
            {activeTab === 'PRINT' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start print:block">
                    {/* ================= แผงควบคุมฝั่งซ้าย (ซ่อนตอนพิมพ์) ================= */}
                    <div className="lg:col-span-4 space-y-4 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-7.5rem)] lg:overflow-y-auto lg:pr-1.5 pb-6 print:hidden text-xs">
                        {/* 1. เลือกลักษณะการจัดกลุ่มรายชื่อ */}
                        <div className="bg-[#111A2E] border border-teal-500/50 rounded-xl p-4 space-y-3">
                            <div className="font-bold text-sm text-[#98FB98]">
                                1. เลือกกลุ่มรายชื่อนักเรียน ({displayStudents.length} คน)
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                                <button
                                    type="button"
                                    onClick={() => setRosterMode('ROOM')}
                                    className={`p-2 rounded-lg border font-bold text-center transition ${
                                        rosterMode === 'ROOM'
                                            ? 'bg-teal-900 border-[#98FB98] text-[#98FB98]'
                                            : 'bg-[#0B1325] border-gray-700 text-gray-300'
                                    }`}
                                >
                                    รายชั้น / รายห้องเรียน
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setRosterMode('MIXED')}
                                    className={`p-2 rounded-lg border font-bold text-center transition ${
                                        rosterMode === 'MIXED'
                                            ? 'bg-teal-900 border-[#98FB98] text-[#98FB98]'
                                            : 'bg-[#0B1325] border-gray-700 text-gray-300'
                                    }`}
                                >
                                    คละชั้น / กิจกรรมชุมนุม
                                </button>
                            </div>

                            {rosterMode === 'ROOM' ? (
                                <div className="grid grid-cols-3 gap-2">
                                    <div>
                                        <label className="text-gray-400 block mb-1">ระดับชั้น</label>
                                        <select
                                            value={selectedGrade}
                                            onChange={e => {
                                                setSelectedGrade(e.target.value)
                                                setSelectedRoom('1')
                                            }}
                                            className="w-full bg-[#0B1325] border border-gray-700 rounded-lg px-2 py-1.5 text-white font-bold"
                                        >
                                            <option value="ALL">ทุกชั้น</option>
                                            {availableGrades.map(g => (
                                                <option key={g} value={g}>{g}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="text-gray-400 block mb-1">ห้อง</label>
                                        <select
                                            value={selectedRoom}
                                            onChange={e => setSelectedRoom(e.target.value)}
                                            className="w-full bg-[#0B1325] border border-gray-700 rounded-lg px-2 py-1.5 text-white font-bold"
                                        >
                                            <option value="ALL">ทุกห้อง</option>
                                            {availableRooms.map(r => (
                                                <option key={r} value={String(r)}>ห้อง {r}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="text-gray-400 block mb-1">เพศ</label>
                                        <select
                                            value={selectedGender}
                                            onChange={e => setSelectedGender(e.target.value as any)}
                                            className="w-full bg-[#0B1325] border border-gray-700 rounded-lg px-2 py-1.5 text-amber-200 font-bold"
                                        >
                                            <option value="ALL">ทั้งหมด</option>
                                            <option value="ชาย">ชาย</option>
                                            <option value="หญิง">หญิง</option>
                                        </select>
                                    </div>
                                </div>
                            ) : (
                                <div className="space-y-2.5 pt-1 border-t border-gray-800">
                                    <div>
                                        <label className="text-gray-300 block mb-1">ชื่อหัวเรื่องรายชื่อกลุ่มกิจกรรม</label>
                                        <input
                                            type="text"
                                            value={customListHeading}
                                            onChange={e => setCustomListHeading(e.target.value)}
                                            className="w-full bg-[#0B1325] border border-teal-500/40 rounded-lg px-2.5 py-1.5 text-white font-bold"
                                        />
                                    </div>
                                    <div className="grid grid-cols-2 gap-2">
                                        <div className="relative">
                                            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-2.5" />
                                            <input
                                                type="text"
                                                value={mixedSearch}
                                                onChange={e => setMixedSearch(e.target.value)}
                                                placeholder="ค้นหาชื่อ/ชั้น..."
                                                className="w-full bg-[#0B1325] border border-gray-700 rounded-lg pl-8 pr-2 py-1.5 text-white"
                                            />
                                        </div>
                                        <select
                                            value={selectedGender}
                                            onChange={e => setSelectedGender(e.target.value as any)}
                                            className="bg-[#0B1325] border border-gray-700 rounded-lg px-2 py-1.5 text-amber-200 font-bold"
                                        >
                                            <option value="ALL">เพศ: ทั้งหมด</option>
                                            <option value="ชาย">เฉพาะชาย</option>
                                            <option value="หญิง">เฉพาะหญิง</option>
                                        </select>
                                    </div>

                                    <div className="max-h-40 overflow-y-auto space-y-1 bg-[#0B1325] p-2 rounded-lg border border-gray-800">
                                        {(data?.students || [])
                                            .filter((s: any) =>
                                                `${s.grade_level}/${s.room_no} ${s.prefix}${s.first_name} ${s.last_name} ${s.student_code || ''}`
                                                    .toLowerCase()
                                                    .includes(mixedSearch.toLowerCase())
                                            )
                                            .slice(0, 60)
                                            .map((s: any) => {
                                                const checked = pickedStudentIds.includes(s.id)
                                                return (
                                                    <label
                                                        key={s.id}
                                                        className="flex items-center justify-between gap-2 px-2 py-1 rounded hover:bg-[#111A2E] cursor-pointer"
                                                    >
                                                        <div className="flex items-center gap-2 truncate">
                                                            <input
                                                                type="checkbox"
                                                                checked={checked}
                                                                onChange={e => {
                                                                    if (e.target.checked) {
                                                                        setPickedStudentIds(p => [...p, s.id])
                                                                    } else {
                                                                        setPickedStudentIds(p => p.filter(id => id !== s.id))
                                                                    }
                                                                }}
                                                                className="accent-teal-400"
                                                            />
                                                            <span className="text-white truncate">
                                                                {s.prefix}{s.first_name} {s.last_name}
                                                            </span>
                                                        </div>
                                                        <span className="text-[10px] text-cyan-300 font-mono shrink-0">
                                                            {s.grade_level}/{s.room_no}
                                                        </span>
                                                    </label>
                                                )
                                            })}
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* 2. ตั้งค่าหัวเอกสาร โลโก้ หัวข้อใช้งาน และครูที่ปรึกษา */}
                        <div className="bg-[#111A2E] border border-teal-500/50 rounded-xl p-4 space-y-3">
                            <div className="font-bold text-sm text-[#98FB98]">2. ตั้งค่าหัวกระดาษ โลโก้ & ครูที่ปรึกษา</div>

                            <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0B1325] p-2.5 rounded-lg border border-gray-800">
                                <label className="inline-flex items-center gap-2 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={showLogo}
                                        onChange={e => setShowLogo(e.target.checked)}
                                        className="accent-teal-400"
                                    />
                                    <span className="font-bold text-white">แสดงโลโก้โรงเรียน</span>
                                </label>
                                <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#111A2E] border border-gray-700 text-teal-300 cursor-pointer hover:border-teal-400">
                                    <ImageIcon className="w-3.5 h-3.5" /> เลือกไฟล์โลโก้
                                    <input type="file" accept="image/*" onChange={handleLocalLogoUpload} className="hidden" />
                                </label>
                            </div>

                            <div>
                                <label className="text-gray-400 block mb-1">ปีการศึกษา</label>
                                <input
                                    type="text"
                                    value={academicYearText}
                                    onChange={e => setAcademicYearText(e.target.value)}
                                    className="w-full bg-[#0B1325] border border-gray-700 rounded-lg px-2.5 py-1.5 text-white font-bold"
                                />
                            </div>

                            {/* เรื่องหรือหัวข้อสำหรับใช้รายชื่อนั้น (เปิด/ปิดได้) */}
                            <div className="p-3 rounded-lg bg-[#0B1325] border border-gray-800 space-y-2">
                                <label className="inline-flex items-center gap-2 cursor-pointer font-bold text-amber-300">
                                    <input
                                        type="checkbox"
                                        checked={includeTopicRow}
                                        onChange={e => setIncludeTopicRow(e.target.checked)}
                                        className="accent-amber-400"
                                    />
                                    <span>ระบุเรื่อง / หัวข้อกิจกรรมที่ใช้รายชื่อ (ถ้ามี)</span>
                                </label>

                                {includeTopicRow && (
                                    <div className="space-y-2 pt-1">
                                        <input
                                            type="text"
                                            value={topicText}
                                            onChange={e => setTopicText(e.target.value)}
                                            placeholder="เช่น นักเรียนเข้าร่วมกิจกรรมวันเข้าพรรษา ณ วัด..."
                                            className="w-full bg-[#111A2E] border border-amber-500/50 rounded-lg px-2.5 py-1.5 text-white"
                                        />
                                        <div className="grid grid-cols-2 gap-2 items-center">
                                            <input
                                                type="date"
                                                value={activityDate}
                                                onChange={e => setActivityDate(e.target.value)}
                                                className="bg-[#111A2E] border border-gray-700 rounded-lg px-2 py-1 text-white"
                                            />
                                            <label className="inline-flex items-center gap-1.5 text-gray-300 cursor-pointer">
                                                <input
                                                    type="checkbox"
                                                    checked={appendDateToTopic}
                                                    onChange={e => setAppendDateToTopic(e.target.checked)}
                                                    className="accent-teal-400"
                                                />
                                                <span>ต่อท้ายด้วย &quot;วันที่ ...&quot;</span>
                                            </label>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* ครูที่ปรึกษา 2 คนในแถวเดียวกัน */}
                            <div className="p-3 rounded-lg bg-[#0B1325] border border-gray-800 space-y-2">
                                <label className="inline-flex items-center gap-2 cursor-pointer font-bold text-teal-300">
                                    <input
                                        type="checkbox"
                                        checked={showAdvisorRow}
                                        onChange={e => setShowAdvisorRow(e.target.checked)}
                                        className="accent-teal-400"
                                    />
                                    <span>แสดงแถวครูที่ปรึกษาและเบอร์โทร (2 คน)</span>
                                </label>

                                {showAdvisorRow && (
                                    <div className="space-y-2 pt-1">
                                        <div className="grid grid-cols-12 gap-1.5">
                                            <input
                                                type="text"
                                                value={advisor1Name}
                                                onChange={e => setAdvisor1Name(e.target.value)}
                                                placeholder="ชื่อครูที่ปรึกษา 1"
                                                className="col-span-7 bg-[#111A2E] border border-gray-700 rounded px-2 py-1 text-white"
                                            />
                                            <input
                                                type="text"
                                                value={advisor1Phone}
                                                onChange={e => setAdvisor1Phone(e.target.value)}
                                                placeholder="เบอร์โทร 1"
                                                className="col-span-5 bg-[#111A2E] border border-gray-700 rounded px-2 py-1 text-white"
                                            />
                                        </div>
                                        <div className="grid grid-cols-12 gap-1.5">
                                            <input
                                                type="text"
                                                value={advisor2Name}
                                                onChange={e => setAdvisor2Name(e.target.value)}
                                                placeholder="ชื่อครูที่ปรึกษา 2"
                                                className="col-span-7 bg-[#111A2E] border border-gray-700 rounded px-2 py-1 text-white"
                                            />
                                            <input
                                                type="text"
                                                value={advisor2Phone}
                                                onChange={e => setAdvisor2Phone(e.target.value)}
                                                placeholder="เบอร์โทร 2"
                                                className="col-span-5 bg-[#111A2E] border border-gray-700 rounded px-2 py-1 text-white"
                                            />
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* 3. ช่องคอลัมน์ว่างทางขวา & ส่วนลงนามท้ายตาราง */}
                        <div className="bg-[#111A2E] border border-teal-500/50 rounded-xl p-4 space-y-3">
                            <div className="font-bold text-sm text-[#98FB98]">3. ช่องคอลัมน์ว่างทางขวา & ส่วนลงนามท้ายตาราง</div>

                            <div className="flex items-center justify-between gap-2">
                                <span className="text-gray-300">จำนวนช่องว่างต่อท้ายชื่อ:</span>
                                <input
                                    type="number"
                                    min={0}
                                    max={15}
                                    value={extraColCount}
                                    onChange={e => handleExtraColCountChange(Number(e.target.value))}
                                    className="w-20 bg-[#0B1325] border border-teal-500/50 rounded-lg px-2 py-1 text-center font-mono font-bold text-[#98FB98]"
                                />
                            </div>

                            {extraColCount > 0 && (
                                <div className="grid grid-cols-2 gap-1.5 bg-[#0B1325] p-2.5 rounded-lg border border-gray-800">
                                    {Array.from({ length: extraColCount }).map((_, idx) => (
                                        <input
                                            key={idx}
                                            type="text"
                                            value={extraColHeaders[idx] ?? ''}
                                            onChange={e => {
                                                const copy = [...extraColHeaders]
                                                copy[idx] = e.target.value
                                                setExtraColHeaders(copy)
                                            }}
                                            placeholder={`หัวคอลัมน์ช่องที่ ${idx + 1}`}
                                            className="bg-[#111A2E] border border-gray-700 rounded px-2 py-1 text-white"
                                        />
                                    ))}
                                </div>
                            )}

                            {/* รูปแบบส่วนลงนามท้ายตาราง */}
                            <div className="space-y-2 pt-2 border-t border-gray-800">
                                <div className="text-gray-300 font-bold">ส่วนท้ายตาราง (เส้นประสำหรับลงนาม):</div>
                                <div className="grid grid-cols-2 gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setSignatureMode('ADVISORS_PAIR')}
                                        className={`p-2 rounded-lg border font-bold text-center ${
                                            signatureMode === 'ADVISORS_PAIR'
                                                ? 'bg-teal-900 border-[#98FB98] text-[#98FB98]'
                                                : 'bg-[#0B1325] border-gray-700 text-gray-300'
                                        }`}
                                    >
                                        แบบ 1: ครูที่ปรึกษา 2 คนคู่กัน
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setSignatureMode('CUSTOM_ROLE')}
                                        className={`p-2 rounded-lg border font-bold text-center ${
                                            signatureMode === 'CUSTOM_ROLE'
                                                ? 'bg-teal-900 border-[#98FB98] text-[#98FB98]'
                                                : 'bg-[#0B1325] border-gray-700 text-gray-300'
                                        }`}
                                    >
                                        แบบ 2: กำหนดตำแหน่งเอง
                                    </button>
                                </div>

                                {signatureMode === 'CUSTOM_ROLE' && (
                                    <div className="space-y-2 bg-[#0B1325] p-2.5 rounded-lg border border-gray-800">
                                        <div className="flex items-center justify-between">
                                            <span className="text-gray-400">จำนวนผู้ลงนาม:</span>
                                            <select
                                                value={customSignerCount}
                                                onChange={e => setCustomSignerCount(Number(e.target.value) as 1 | 2)}
                                                className="bg-[#111A2E] border border-gray-700 rounded px-2 py-1 text-white"
                                            >
                                                <option value={1}>1 คน (จัดขวา)</option>
                                                <option value={2}>2 คน (ซ้าย - ขวา คู่กัน)</option>
                                            </select>
                                        </div>

                                        <div className="space-y-1.5">
                                            <input
                                                type="text"
                                                value={signer1Name}
                                                onChange={e => setSigner1Name(e.target.value)}
                                                placeholder="ชื่อ-สกุล ผู้ลงนามคนที่ 1 (เว้นว่าง = เส้นประ)"
                                                className="w-full bg-[#111A2E] border border-gray-700 rounded px-2 py-1 text-white"
                                            />
                                            <input
                                                type="text"
                                                list="signer-role-presets"
                                                value={signer1Role}
                                                onChange={e => setSigner1Role(e.target.value)}
                                                placeholder="ตำแหน่ง เช่น ครูผู้สอนประจำวิชา"
                                                className="w-full bg-[#111A2E] border border-gray-700 rounded px-2 py-1 text-amber-200"
                                            />
                                        </div>

                                        {customSignerCount === 2 && (
                                            <div className="space-y-1.5 pt-1 border-t border-gray-800">
                                                <input
                                                    type="text"
                                                    value={signer2Name}
                                                    onChange={e => setSigner2Name(e.target.value)}
                                                    placeholder="ชื่อ-สกุล ผู้ลงนามคนที่ 2"
                                                    className="w-full bg-[#111A2E] border border-gray-700 rounded px-2 py-1 text-white"
                                                />
                                                <input
                                                    type="text"
                                                    list="signer-role-presets"
                                                    value={signer2Role}
                                                    onChange={e => setSigner2Role(e.target.value)}
                                                    placeholder="ตำแหน่ง เช่น ครูผู้ควบคุม"
                                                    className="w-full bg-[#111A2E] border border-gray-700 rounded px-2 py-1 text-amber-200"
                                                />
                                            </div>
                                        )}

                                        <datalist id="signer-role-presets">
                                            <option value="ครูผู้สอนประจำวิชา" />
                                            <option value="ครูผู้ควบคุม" />
                                            <option value="ครูที่ปรึกษาชมรม/ชุมนุม" />
                                            <option value="ผู้รับผิดชอบกิจกรรม" />
                                            <option value="หัวหน้างานทะเบียนและวัดผล" />
                                        </datalist>
                                    </div>
                                )}
                            </div>

                            <button
                                type="button"
                                onClick={() => window.print()}
                                className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 font-bold text-white flex items-center justify-center gap-2 shadow-lg text-sm"
                            >
                                <Printer className="w-4 h-4" /> สั่งพิมพ์ใบรายชื่อ A4 / บันทึก PDF
                            </button>
                        </div>
                    </div>

                    {/* ================= พรีวิวกระดาษ A4 ฝั่งขวา (พิมพ์ออกกระดาษตรงนี้) ================= */}
                    <div className="lg:col-span-8 print:w-full">
                        <article
                            className="bg-white text-black shadow-2xl mx-auto p-[1.2cm] w-full max-w-[210mm] min-h-[297mm] print:shadow-none print:p-[1cm]"
                            style={{ fontFamily: "'TH Sarabun IT๙', 'TH Sarabun New', sans-serif", fontSize: '15pt', lineHeight: 1.28 }}
                        >
                            {/* ส่วนหัว: โลโก้โรงเรียน + ชื่อโรงเรียนจัดกึ่งกลาง */}
                            <div className="text-center space-y-0.5 mb-2">
                                {showLogo && customLogoUrl && (
                                    <img
                                        src={customLogoUrl}
                                        alt="โลโก้โรงเรียน"
                                        className="w-16 h-16 object-contain mx-auto mb-1"
                                    />
                                )}
                                <div className="text-[18pt] font-bold">{schoolName}</div>

                                <div className="text-[16pt] font-bold">
                                    {rosterMode === 'ROOM' ? (
                                        <>
                                            รายชื่อนักเรียนชั้น{' '}
                                            {selectedGrade === 'ALL'
                                                ? 'ทุกระดับชั้น'
                                                : selectedRoom === 'ALL'
                                                  ? `${selectedGrade} (ทุกห้อง)`
                                                  : `${selectedGrade}/${selectedRoom}`}{' '}
                                            ปีการศึกษา {academicYearText}
                                            {selectedGender !== 'ALL' ? ` (เฉพาะนักเรียน${selectedGender})` : ''}
                                        </>
                                    ) : (
                                        <>
                                            {customListHeading} ปีการศึกษา {academicYearText}
                                        </>
                                    )}
                                </div>

                                {/* แถวเรื่อง/หัวข้อสำหรับใช้รายชื่อ (แสดงเมื่อเปิดใช้งาน) */}
                                {includeTopicRow && topicText.trim() !== '' && (
                                    <div className="text-[15pt] font-bold">
                                        {topicText}
                                        {appendDateToTopic ? ` วันที่ ${formatThaiDate(activityDate)}` : ''}
                                    </div>
                                )}

                                {/* แถวครูที่ปรึกษาและหมายเลขโทรศัพท์ 2 คนในแถวเดียวกัน */}
                                {showAdvisorRow && (advisor1Name || advisor2Name) && (
                                    <div className="text-[14pt] pt-0.5 flex flex-wrap items-center justify-center gap-x-6 gap-y-0.5">
                                        {advisor1Name && (
                                            <span>
                                                <strong className="font-bold">ครูที่ปรึกษา:</strong> {advisor1Name}
                                                {advisor1Phone ? ` โทร. ${advisor1Phone}` : ''}
                                            </span>
                                        )}
                                        {advisor2Name && (
                                            <span>
                                                <strong className="font-bold">{advisor1Name ? 'และ' : 'ครูที่ปรึกษา:'}</strong>{' '}
                                                {advisor2Name}
                                                {advisor2Phone ? ` โทร. ${advisor2Phone}` : ''}
                                            </span>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* ตารางรายชื่อนักเรียน + ช่องคอลัมน์ว่างทางขวา */}
                            <table className="w-full border-collapse border border-black text-[14pt]">
                                <thead>
                                    <tr className="bg-gray-100 text-center font-bold">
                                        <th className="border border-black py-1 px-1 w-10">ที่</th>
                                        {showRoomColumn && <th className="border border-black py-1 px-1 w-16">ห้อง</th>}
                                        <th className="border border-black py-1 px-1.5 w-24">เลขประจำตัว</th>
                                        <th className="border border-black py-1 px-1 w-12">เลขที่</th>
                                        <th className="border border-black py-1 px-2">ชื่อ - สกุล</th>
                                        {Array.from({ length: extraColCount }).map((_, idx) => (
                                            <th key={idx} className="border border-black py-1 px-1.5 min-w-[56px]">
                                                {extraColHeaders[idx] || ''}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {displayStudents.length === 0 ? (
                                        <tr>
                                            <td
                                                colSpan={4 + (showRoomColumn ? 1 : 0) + extraColCount}
                                                className="border border-black py-8 text-center text-gray-500"
                                            >
                                                ไม่พบรายชื่อนักเรียนตามเงื่อนไขที่เลือก
                                            </td>
                                        </tr>
                                    ) : (
                                        displayStudents.map((st: any, idx: number) => (
                                            <tr key={st.id}>
                                                <td className="border border-black py-0.5 px-1 text-center">{idx + 1}</td>
                                                {showRoomColumn && (
                                                    <td className="border border-black py-0.5 px-1 text-center">
                                                        {st.grade_level}/{st.room_no}
                                                    </td>
                                                )}
                                                <td className="border border-black py-0.5 px-1.5 text-center">
                                                    {st.student_code || '-'}
                                                </td>
                                                <td className="border border-black py-0.5 px-1 text-center">{st.seat_no}</td>
                                                <td className="border border-black py-0.5 px-2 whitespace-nowrap">
                                                    {st.prefix}{st.first_name} {st.last_name}
                                                </td>
                                                {Array.from({ length: extraColCount }).map((_, cIdx) => (
                                                    <td key={cIdx} className="border border-black py-0.5 px-1"></td>
                                                ))}
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>

                            {/* ส่วนท้ายตาราง: เส้นประสำหรับลงนาม 2 ลักษณะ */}
                            {signatureMode === 'ADVISORS_PAIR' ? (
                                <div className="grid grid-cols-2 gap-8 mt-8 text-center text-[14pt]">
                                    <div>
                                        <div>ลงชื่อ......................................................</div>
                                        <div>({advisor1Name || '......................................................'})</div>
                                        <div>ครูที่ปรึกษา</div>
                                    </div>
                                    <div>
                                        <div>ลงชื่อ......................................................</div>
                                        <div>({advisor2Name || '......................................................'})</div>
                                        <div>ครูที่ปรึกษา</div>
                                    </div>
                                </div>
                            ) : customSignerCount === 1 ? (
                                <div className="grid grid-cols-2 gap-8 mt-8 text-center text-[14pt]">
                                    <div></div>
                                    <div>
                                        <div>ลงชื่อ......................................................</div>
                                        <div>({signer1Name || '......................................................'})</div>
                                        <div>{signer1Role || 'ครูผู้สอนประจำวิชา'}</div>
                                    </div>
                                </div>
                            ) : (
                                <div className="grid grid-cols-2 gap-8 mt-8 text-center text-[14pt]">
                                    <div>
                                        <div>ลงชื่อ......................................................</div>
                                        <div>({signer1Name || '......................................................'})</div>
                                        <div>{signer1Role || 'ครูผู้สอนประจำวิชา'}</div>
                                    </div>
                                    <div>
                                        <div>ลงชื่อ......................................................</div>
                                        <div>({signer2Name || '......................................................'})</div>
                                        <div>{signer2Role || 'ครูผู้ควบคุม'}</div>
                                    </div>
                                </div>
                            )}
                        </article>
                    </div>
                </div>
            )}
        </div>
    )
}

export default function AcademicStudentsPage() {
    return (
        <Suspense fallback={<div className="p-8 text-teal-300 font-bold">กำลังโหลดหน้ารายงานรายชื่อนักเรียน...</div>}>
            <AcademicStudentsManagerContent />
        </Suspense>
    )
}