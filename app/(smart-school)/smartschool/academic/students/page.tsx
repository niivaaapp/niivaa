'use client'

import { useState, useEffect, useMemo, Suspense } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import {
    ArrowLeft, Upload, Printer, Users, UserCheck,
    Save, FileSpreadsheet, Image as ImageIcon, Search,
    Download, HelpCircle, BookOpen, X,
    Plus, Trash2, Type, Crown
} from 'lucide-react'
import { createClient } from '@/utils/supabase/client'
import {
    getAcademicOverviewData,
    importStudentsAndHomerooms,
    saveHomeroomAdvisors
} from '../actions'

type FontNumeralMode = 'TH_IT9' | 'TH_NEW'

const THAI_DIGITS = ['๐', '๑', '๒', '๓', '๔', '๕', '๖', '๗', '๘', '๙']

/** แปลงตัวเลขในข้อความให้เป็นเลขไทย (๐-๙) หรือเลขอารบิก (0-9) ตามโหมดฟอนต์ที่เลือก */
function formatNumeralText(value: string | number | null | undefined, mode: FontNumeralMode): string {
    if (value === null || value === undefined) return ''
    const str = String(value)
    if (mode === 'TH_IT9') {
        return str.replace(/[0-9]/g, d => THAI_DIGITS[Number(d)])
    }
    return str.replace(/[๐-๙]/g, d => {
        const idx = THAI_DIGITS.indexOf(d)
        return idx >= 0 ? String(idx) : d
    })
}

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

function parseGradeAndRoom(rawGrade: unknown, rawRoom: unknown): { grade_level: string; room_no: number } {
    const gStr = String(rawGrade || '').trim()
    const rStr = String(rawRoom || '').trim()

    if (gStr.includes('/')) {
        const [gPart, rPart] = gStr.split('/')
        const cleanRoom = String(rPart || '').replace(/\D/g, '')
        return {
            grade_level: gPart.trim() || 'ม.1',
            room_no: parseInt(cleanRoom, 10) || 1
        }
    }

    const cleanRoom = rStr.replace(/\D/g, '')
    return {
        grade_level: gStr || 'ม.1',
        room_no: parseInt(cleanRoom, 10) || 1
    }
}

function isPaidProOrPremiumPlan(rawPlan: unknown): boolean {
    const p = String(rawPlan || '').trim().toUpperCase()
    return (
        p.includes('PRO') ||
        p.includes('PREMIUM') ||
        p.includes('ENTERPRISE')
    )
}

interface ExtraColumn {
    id: string
    header: string
    width: number // px
}

function AcademicStudentsManagerContent() {
    const searchParams = useSearchParams()
    const initialTab = searchParams?.get('tab') === 'IMPORT' ? 'IMPORT' : 'PRINT'

    const [activeTab, setActiveTab] = useState<'PRINT' | 'IMPORT'>(initialTab)
    const [isLoading, setIsLoading] = useState(true)
    const [data, setData] = useState<any>(null)

    // สถานะแพ็กเกจ (ซ่อนลายน้ำอัตโนมัติเมื่ออัปเกรดเป็น Pro หรือ Premium)
    const [isProOrPremium, setIsProOrPremium] = useState(false)
    const [previewHideWatermark, setPreviewHideWatermark] = useState(false)

    // Slide-Over Manual Drawer
    const [isManualOpen, setIsManualOpen] = useState(false)

    // การตั้งค่ากระดาษ (แนวตั้ง / แนวนอน) และฟอนต์ (เลขไทย / เลขอารบิก)
    const [paperOrientation, setPaperOrientation] = useState<'PORTRAIT' | 'LANDSCAPE'>('PORTRAIT')
    const [fontNumeralMode, setFontNumeralMode] = useState<FontNumeralMode>('TH_IT9')

    // ตัวกรองและโหมดรายชื่อ
    const [rosterMode, setRosterMode] = useState<'ROOM' | 'MIXED'>('ROOM')
    const [selectedGrade, setSelectedGrade] = useState<string>('')
    const [selectedRoom, setSelectedRoom] = useState<string>('')
    const [selectedGender, setSelectedGender] = useState<'ALL' | 'ชาย' | 'หญิง'>('ALL')

    // โหมดคละระดับชั้น / กิจกรรมชุมนุม
    const [mixedSearch, setMixedSearch] = useState('')
    const [pickedStudentIds, setPickedStudentIds] = useState<string[]>([])
    const [customListHeading, setCustomListHeading] = useState('รายชื่อนักเรียนเข้าร่วมกิจกรรมชุมนุม')

    // ตั้งค่าหัวกระดาษ
    const todayIso = new Date().toISOString().split('T')[0]
    const [showLogo, setShowLogo] = useState(true)
    const [customLogoUrl, setCustomLogoUrl] = useState('')
    const [academicYearText, setAcademicYearText] = useState('2569')

    // เรื่อง/หัวข้อ และ วันที่ (แยกแถวได้)
    const [includeTopic, setIncludeTopic] = useState(true)
    const [topicText, setTopicText] = useState('นักเรียนเข้าร่วมกิจกรรมวันเข้าพรรษา ณ วัด........................................')
    const [includeDate, setIncludeDate] = useState(true)
    const [activityDate, setActivityDate] = useState(todayIso)
    const [headerLayout, setHeaderLayout] = useState<'SEPARATE_ROWS' | 'SAME_ROW'>('SEPARATE_ROWS')

    // ครูที่ปรึกษา 2 คน
    const [showAdvisorRow, setShowAdvisorRow] = useState(true)
    const [advisor1Name, setAdvisor1Name] = useState('')
    const [advisor1Phone, setAdvisor1Phone] = useState('')
    const [advisor2Name, setAdvisor2Name] = useState('')
    const [advisor2Phone, setAdvisor2Phone] = useState('')
    const [isAdvisorAutoSynced, setIsAdvisorAutoSynced] = useState(false)

    // ตั้งค่าคอลัมน์ตามความต้องการ
    const col1Width = 45 // เลขที่
    const col2Width = 90 // เลขประจำตัว
    const [showStudentCode, setShowStudentCode] = useState(true)
    const [nameColWidth, setNameColWidth] = useState<number>(210)

    const [extraCols, setExtraCols] = useState<ExtraColumn[]>([
        { id: 'col_1', header: 'ลงชื่อ', width: 75 },
        { id: 'col_2', header: 'คะแนน', width: 60 },
        { id: 'col_3', header: 'หมายเหตุ', width: 90 }
    ])

    const maxExtraCols = paperOrientation === 'PORTRAIT' ? 9 : 16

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

    const fmt = (val: string | number | null | undefined) => formatNumeralText(val, fontNumeralMode)

    const loadData = async () => {
        setIsLoading(true)
        try {
            const res = await getAcademicOverviewData()
            if (res.success && 'data' in res && res.data) {
                const overviewData = res.data as any
                setData(overviewData)
                setAcademicYearText(overviewData.school?.academicYear || '2569')
                if (overviewData.school?.logoUrl) {
                    setCustomLogoUrl(overviewData.school.logoUrl)
                }

                // ตรวจสอบแพ็กเกจ Pro / Premium จากข้อมูลโรงเรียนหรือ Workspace
                const planCandidate =
                    overviewData.school?.plan ||
                    overviewData.school?.subscription_tier ||
                    overviewData.school?.subscription_plan ||
                    overviewData.school?.tier ||
                    overviewData.workspace?.plan ||
                    overviewData.workspace?.subscription_tier
                if (isPaidProOrPremiumPlan(planCandidate)) {
                    setIsProOrPremium(true)
                } else {
                    try {
                        const supabase = createClient()
                        const { data: authData } = await supabase.auth.getUser()
                        if (authData?.user) {
                            const { data: wsList } = await supabase
                                .from('workspaces')
                                .select('*')
                                .eq('owner_id', authData.user.id)
                            const hasPaidWs = (wsList || []).some((w: any) =>
                                isPaidProOrPremiumPlan(w.plan || w.plan_code || w.subscription_tier || w.tier)
                            )
                            if (hasPaidWs) setIsProOrPremium(true)
                        }
                    } catch {
                        // หากยังไม่มีตาราง/คอลัมน์แพ็กเกจ ให้แสดงลายน้ำตามค่าเริ่มต้น
                    }
                }

                const firstGrade: string = overviewData.studentSummary?.gradeStats?.[0]?.gradeLevel || ''
                if (firstGrade && !selectedGrade) {
                    setSelectedGrade(firstGrade)
                    const roomsForFirst: number[] = (overviewData.students || [])
                        .filter((s: any) => s.grade_level === firstGrade)
                        .map((s: any) => Number(s.room_no) || 1)
                    const minRoom = roomsForFirst.length > 0 ? Math.min(...roomsForFirst) : 1
                    setSelectedRoom(String(minRoom))
                }
            }
        } finally {
            setIsLoading(false)
        }
    }

    useEffect(() => {
        loadData()
    }, [])

    const availableGrades: string[] = useMemo(
        () => (data?.studentSummary?.gradeStats || []).map((g: any) => String(g.gradeLevel)),
        [data]
    )

    const availableRooms: number[] = useMemo(() => {
        const list = (data?.students || []).filter(
            (s: any) => !selectedGrade || selectedGrade === 'ALL' || s.grade_level === selectedGrade
        )
        const set = new Set<number>(list.map((s: any) => Number(s.room_no) || 1))
        return Array.from(set).sort((a, b) => a - b)
    }, [data, selectedGrade])

    // ซิงก์ครูที่ปรึกษา 2 คนอัตโนมัติเมื่อเปลี่ยนชั้น/ห้อง
    useEffect(() => {
        if (!data?.homerooms || !selectedGrade || selectedGrade === 'ALL' || !selectedRoom || selectedRoom === 'ALL') {
            setAdvisor1Name('')
            setAdvisor1Phone('')
            setAdvisor2Name('')
            setAdvisor2Phone('')
            setIsAdvisorAutoSynced(false)
            return
        }
        const hr = data.homerooms.find(
            (h: any) => h.grade_level === selectedGrade && Number(h.room_no) === Number(selectedRoom)
        )
        if (hr) {
            setAdvisor1Name(hr.advisor_1_name || '')
            setAdvisor1Phone(hr.advisor_1_phone || '')
            setAdvisor2Name(hr.advisor_2_name || '')
            setAdvisor2Phone(hr.advisor_2_phone || '')
            setHrEmp1(hr.advisor_1_emp_code || '')
            setHrPhone1(hr.advisor_1_phone || '')
            setHrEmp2(hr.advisor_2_emp_code || '')
            setHrPhone2(hr.advisor_2_phone || '')
            setIsAdvisorAutoSynced(true)
        } else {
            setAdvisor1Name('')
            setAdvisor1Phone('')
            setAdvisor2Name('')
            setAdvisor2Phone('')
            setIsAdvisorAutoSynced(false)
        }
    }, [data, selectedGrade, selectedRoom])

    // จัดการเพิ่ม-ลด คอลัมน์อื่นๆ
    const handleAddExtraColumn = () => {
        if (extraCols.length >= maxExtraCols) {
            alert(`ขนาดกระดาษ ${paperOrientation === 'PORTRAIT' ? 'แนวตั้ง' : 'แนวนอน'} แนะนำจำนวนคอลัมน์เพิ่มเติมไม่เกิน ${maxExtraCols} คอลัมน์ เพื่อความสวยงามและไม่ล้นหน้ากระดาษ`)
            return
        }
        const newId = `col_${Date.now()}`
        setExtraCols(prev => [...prev, { id: newId, header: `ช่องที่ ${prev.length + 1}`, width: 70 }])
    }

    const handleRemoveExtraColumn = (index: number) => {
        setExtraCols(prev => prev.filter((_, i) => i !== index))
    }

    const handleUpdateExtraCol = <K extends keyof ExtraColumn>(index: number, key: K, value: ExtraColumn[K]) => {
        setExtraCols(prev => prev.map((col, i) => (i === index ? { ...col, [key]: value } : col)))
    }

    // Preset คอลัมน์ด่วน
    const applyColumnPreset = (presetType: 'CHECKLIST' | 'SCORES' | 'WEEKLY') => {
        if (presetType === 'CHECKLIST') {
            setExtraCols([
                { id: 'c1', header: 'มาเรียน', width: 65 },
                { id: 'c2', header: 'ลา', width: 55 },
                { id: 'c3', header: 'ขาด', width: 55 },
                { id: 'c4', header: 'หมายเหตุ', width: 100 }
            ])
        } else if (presetType === 'SCORES') {
            setExtraCols([
                { id: 's1', header: 'ครั้งที่ 1', width: 55 },
                { id: 's2', header: 'ครั้งที่ 2', width: 55 },
                { id: 's3', header: 'ครั้งที่ 3', width: 55 },
                { id: 's4', header: 'รวม (30)', width: 65 },
                { id: 's5', header: 'หมายเหตุ', width: 90 }
            ])
        } else if (presetType === 'WEEKLY') {
            const days = ['จันทร์', 'อังคาร', 'พุธ', 'พฤหัสฯ', 'ศุกร์']
            const cols: ExtraColumn[] = days.map((d, i) => ({ id: `w_${i}`, header: d, width: 55 }))
            cols.push({ id: 'w_note', header: 'สรุป/หมายเหตุ', width: 95 })
            setExtraCols(cols)
        }
    }

    // ค้นหาและคัดเลือกรายชื่อ
    const filteredMixedCandidates = useMemo(() => {
        const q = mixedSearch.trim().toLowerCase()
        return (data?.students || []).filter((s: any) => {
            if (selectedGender !== 'ALL' && s.gender !== selectedGender) return false
            if (!q) return true
            return `${s.grade_level}/${s.room_no} ${s.prefix}${s.first_name} ${s.last_name} ${s.student_code || ''} ${s.club_name || ''}`
                .toLowerCase()
                .includes(q)
        })
    }, [data, mixedSearch, selectedGender])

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

    const showRoomColumn = rosterMode === 'MIXED' || selectedRoom === 'ALL' || selectedGrade === 'ALL'
    const shouldShowWatermark = !isProOrPremium && !previewHideWatermark
    const totalColumnCount = 1 + (showStudentCode ? 1 : 0) + (showRoomColumn ? 1 : 0) + 1 + extraCols.length

    // สั่งพิมพ์เอกสาร A4
    const handlePrintRoster = () => {
        const previewEl = document.getElementById('student-roster-preview-scroll')
        if (previewEl) previewEl.scrollTop = 0
        window.scrollTo(0, 0)
        window.print()
    }

    // ดาวน์โหลด Excel Template
    const handleDownloadExcelTemplate = async () => {
        try {
            const XLSX = await import('xlsx')
            const wb = XLSX.utils.book_new()

            const emps: any[] = data?.employees || []
            const emp1 = emps[0]
            const emp2 = emps[1]
            const emp1FullName = emp1
                ? `${emp1.prefix || ''}${emp1.first_name || ''} ${emp1.last_name || ''}`.trim()
                : 'นายตัวอย่าง ใจดี'
            const emp2FullName = emp2
                ? `${emp2.prefix || ''}${emp2.first_name || ''} ${emp2.last_name || ''}`.trim()
                : 'นางสาวสมหญิง รักเรียน'

            const studentRows = [
                {
                    'ระดับชั้น': 'ม.1',
                    'ห้อง': 1,
                    'เลขที่': 1,
                    'เลขประจำตัวนักเรียน': '69001',
                    'คำนำหน้า': 'เด็กชาย',
                    'ชื่อ': 'รักเรียน',
                    'สกุล': 'เพียรศึกษา',
                    'เพศ': 'ชาย',
                    'ชุมนุม': 'คอมพิวเตอร์และหุ่นยนต์'
                },
                {
                    'ระดับชั้น': 'ม.1',
                    'ห้อง': 1,
                    'เลขที่': 2,
                    'เลขประจำตัวนักเรียน': '69002',
                    'คำนำหน้า': 'เด็กหญิง',
                    'ชื่อ': 'มานี',
                    'สกุล': 'มีวินัย',
                    'เพศ': 'หญิง',
                    'ชุมนุม': 'รักษ์ภาษาไทย'
                }
            ]
            const ws1 = XLSX.utils.json_to_sheet(studentRows)
            ws1['!cols'] = [
                { wch: 12 }, { wch: 8 }, { wch: 8 }, { wch: 22 },
                { wch: 14 }, { wch: 18 }, { wch: 18 }, { wch: 10 }, { wch: 26 }
            ]
            XLSX.utils.book_append_sheet(wb, ws1, 'รายชื่อนักเรียน')

            const homeroomRows = [
                {
                    'ระดับชั้น': 'ม.1',
                    'ห้อง': 1,
                    'รหัสบุคลากร_1 (ถ้ามี)': emp1?.emp_code || 'EMP001',
                    'ชื่อ-สกุล ครูที่ปรึกษาคนที่ 1': emp1FullName,
                    'เบอร์โทรศัพท์_1': emp1?.phone || '081-234-5678',
                    'รหัสบุคลากร_2 (ถ้ามี)': emp2?.emp_code || 'EMP002',
                    'ชื่อ-สกุล ครูที่ปรึกษาคนที่ 2': emp2FullName,
                    'เบอร์โทรศัพท์_2': emp2?.phone || '089-876-5432'
                }
            ]
            const ws2 = XLSX.utils.json_to_sheet(homeroomRows)
            ws2['!cols'] = [
                { wch: 12 }, { wch: 8 }, { wch: 22 }, { wch: 28 },
                { wch: 18 }, { wch: 22 }, { wch: 28 }, { wch: 18 }
            ]
            XLSX.utils.book_append_sheet(wb, ws2, 'ครูที่ปรึกษาประจำห้อง')

            XLSX.utils.book_append_sheet(
                wb,
                XLSX.utils.json_to_sheet(
                    emps.map((e: any) => ({
                        'รหัสบุคลากร (emp_code)': e.emp_code || '',
                        'ชื่อ-สกุล': `${e.prefix || ''}${e.first_name || ''} ${e.last_name || ''}`.trim(),
                        'ตำแหน่ง': e.position_title || e.role_name || '',
                        'เบอร์โทรศัพท์': e.phone || ''
                    }))
                ),
                'รายชื่อบุคลากรอ้างอิง'
            )

            XLSX.writeFile(wb, 'NiiVaa_SmartSchool_Student_Import_Template.xlsx')
        } catch (err: any) {
            alert('ไม่สามารถสร้างไฟล์เทมเพลต Excel ได้: ' + (err?.message || 'เกิดข้อผิดพลาด'))
        }
    }

    const handleExcelFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (!file) return

        try {
            const XLSX = await import('xlsx')
            const buffer = await file.arrayBuffer()
            const workbook = XLSX.read(buffer, { type: 'array' })

            const sheet1Name = workbook.SheetNames.find(n => n.includes('นักเรียน')) || workbook.SheetNames[0]
            if (!sheet1Name) throw new Error('ไม่พบชีตข้อมูลในไฟล์ Excel')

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
            alert('ไม่สามารถอ่านไฟล์ Excel ได้: ' + (err?.message || 'เกิดข้อผิดพลาด'))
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
                const importedCount = 'importedCount' in res ? res.importedCount : parsedStudents.length
                alert(`นำเข้ารายชื่อนักเรียนสำเร็จ ${importedCount} คน`)
                setParsedStudents([])
                setParsedHomerooms([])
                setActiveTab('PRINT')
                await loadData()
            } else {
                const errMsg = 'error' in res ? res.error : 'ไม่สามารถนำเข้าข้อมูลได้'
                alert('นำเข้าไม่สำเร็จ: ' + errMsg)
            }
        } finally {
            setIsImporting(false)
        }
    }

    const handleSaveRoomAdvisors = async () => {
        if (!selectedGrade || selectedGrade === 'ALL' || !selectedRoom || selectedRoom === 'ALL') return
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
                const errMsg = 'error' in res ? res.error : 'ไม่สามารถบันทึกข้อมูลได้'
                alert('บันทึกไม่สำเร็จ: ' + errMsg)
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
    const selectedFontFamily =
        fontNumeralMode === 'TH_IT9'
            ? "'TH Sarabun IT๙', 'TH Sarabun New', sans-serif"
            : "'TH Sarabun New', 'Sarabun', sans-serif"

    return (
        <div className="p-4 md:p-6 max-w-[1600px] mx-auto text-white space-y-5 print:p-0 print:m-0 print:max-w-none print:bg-white">
            {/* กฎ CSS สำหรับการสั่งพิมพ์ A4: ตัดพื้นหลังและระยะเว้นด้านบนของ Layout หลักออกทั้งหมด + แสดงลายน้ำชิดขอบล่างกลางหน้า */}
            <style jsx global>{`
                @media print {
                    @page {
                        size: A4 ${paperOrientation.toLowerCase()};
                        margin: 1cm 1cm 1.15cm 1cm;
                    }

                    html,
                    body,
                    body div,
                    main,
                    section {
                        overflow: visible !important;
                        height: auto !important;
                        max-height: none !important;
                        min-height: 0 !important;
                    }

                    html,
                    body,
                    body *:not(#student-roster-print-sheet):not(#student-roster-print-sheet *) {
                        background: transparent !important;
                        background-color: transparent !important;
                        background-image: none !important;
                        padding: 0 !important;
                        margin: 0 !important;
                        border: none !important;
                        box-shadow: none !important;
                    }

                    html,
                    body {
                        background: #ffffff !important;
                        color: #000000 !important;
                        -webkit-print-color-adjust: exact;
                        print-color-adjust: exact;
                    }

                    /* ซ่อนแถบเมนู แบนเนอร์แจ้งเตือนทดลองใช้ และองค์ประกอบอื่นทั้งหมดที่อยู่นอกแผ่นใบรายชื่อ */
                    body *:not(:has(#student-roster-print-sheet)):not(#student-roster-print-sheet):not(#student-roster-print-sheet *) {
                        display: none !important;
                    }

                    #student-roster-print-sheet {
                        position: static !important;
                        display: block !important;
                        width: 100% !important;
                        max-width: none !important;
                        min-height: auto !important;
                        margin: 0 !important;
                        padding: 0 0 18px 0 !important;
                        background: #ffffff !important;
                        color: #000000 !important;
                        box-shadow: none !important;
                        border: none !important;
                    }

                    #student-roster-print-sheet thead {
                        display: table-header-group !important;
                    }

                    #student-roster-print-sheet tr {
                        break-inside: avoid !important;
                        page-break-inside: avoid !important;
                    }

                    #student-roster-watermark {
                        position: fixed !important;
                        bottom: 0 !important;
                        left: 0 !important;
                        right: 0 !important;
                        width: 100% !important;
                        text-align: center !important;
                        background: transparent !important;
                        padding: 0 !important;
                        margin: 0 !important;
                    }
                }
            `}</style>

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
                        <Users className="w-6 h-6" /> ทะเบียนรายชื่อนักเรียน &amp; พิมพ์ใบรายชื่อ A4
                    </h1>
                </div>

                {/* สลับ 2 แท็บหลัก + ปุ่มเปิดคู่มือ */}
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
                        <Upload className="w-4 h-4" /> นำเข้า Excel &amp; ตั้งค่าครูที่ปรึกษา
                    </button>
                    <button
                        type="button"
                        onClick={() => setIsManualOpen(true)}
                        className="px-3.5 py-2 rounded-xl font-bold flex items-center gap-1.5 border border-sky-400/50 bg-sky-950/70 hover:bg-sky-900/70 text-sky-200 transition"
                    >
                        <HelpCircle className="w-4 h-4 text-sky-300" /> คู่มือการใช้งาน
                    </button>
                </div>
            </header>

            {/* แท็บที่ 1: นำเข้า Excel & ตั้งค่าครูที่ปรึกษา */}
            {activeTab === 'IMPORT' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 print:hidden text-xs">
                    <div className="lg:col-span-7 bg-[#111A2E] border border-teal-500/40 rounded-2xl p-6 space-y-4 shadow-xl">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 text-base font-bold text-[#98FB98]">
                                <FileSpreadsheet className="w-5 h-5" /> 1. นำเข้ารายชื่อนักเรียนและครูที่ปรึกษาจากไฟล์ Excel (.xlsx)
                            </div>
                            <button
                                type="button"
                                onClick={handleDownloadExcelTemplate}
                                className="px-3.5 py-2 rounded-xl border border-amber-400/60 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 font-bold inline-flex items-center gap-1.5 transition shadow"
                            >
                                <Download className="w-4 h-4" /> ดาวน์โหลดเทมเพลต Excel (.xlsx)
                            </button>
                        </div>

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
                                <div className="flex flex-wrap items-center justify-between gap-2 bg-emerald-950/60 border border-emerald-500/40 rounded-xl p-3">
                                    <span className="font-bold text-[#98FB98]">
                                        พร้อมนำเข้า: นักเรียน {parsedStudents.length} คน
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
                            </div>
                        )}
                    </div>

                    {/* กล่องขวา: ตั้งค่าครูที่ปรึกษาประจำห้อง */}
                    <div className="lg:col-span-5 bg-[#111A2E] border border-amber-500/40 rounded-2xl p-6 space-y-4 shadow-xl">
                        <div className="flex items-center gap-2 text-base font-bold text-amber-300">
                            <UserCheck className="w-5 h-5" /> 2. ตั้งค่าครูที่ปรึกษาประจำห้อง (ห้องละ 2 คน)
                        </div>
                        <p className="text-gray-300">
                            เลือกระดับชั้นและห้องเรียนเพื่อจับคู่ครูที่ปรึกษา 2 คน สำหรับระบบดึงอัตโนมัติ
                        </p>

                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="text-gray-300 block mb-1">ระดับชั้น</label>
                                <select
                                    value={selectedGrade === 'ALL' ? (availableGrades[0] || '') : selectedGrade}
                                    onChange={e => {
                                        setSelectedGrade(e.target.value)
                                        setSelectedRoom('1')
                                    }}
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
                                    value={selectedRoom === 'ALL' ? String(availableRooms[0] || 1) : selectedRoom}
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
                            disabled={isSavingHr || !selectedGrade || selectedGrade === 'ALL' || !selectedRoom || selectedRoom === 'ALL'}
                            onClick={handleSaveRoomAdvisors}
                            className="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 font-bold text-white flex items-center justify-center gap-1.5 shadow"
                        >
                            <Save className="w-4 h-4" />
                            {isSavingHr ? 'กำลังบันทึก...' : 'บันทึกครูที่ปรึกษาประจำห้อง'}
                        </button>
                    </div>
                </div>
            )}

            {/* แท็บที่ 2: ตั้งค่า แก้ไข และพิมพ์ใบรายชื่อ A4 */}
            {activeTab === 'PRINT' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start print:block">
                    {/* ================= แผงควบคุมฝั่งซ้าย (ซ่อนตอนพิมพ์) ================= */}
                    <div className="lg:col-span-4 space-y-4 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-7.5rem)] lg:overflow-y-auto lg:pr-1.5 pb-6 print:hidden text-xs">
                        {/* ตั้งค่าขนาดกระดาษ (แนวตั้ง / แนวนอน) และฟอนต์ (เลขไทย / เลขอารบิก) */}
                        <div className="bg-[#111A2E] border border-teal-500/50 rounded-xl p-4 space-y-3">
                            <div className="font-bold text-sm text-[#98FB98] flex items-center justify-between">
                                <span>ตั้งค่าหน้ากระดาษ A4 &amp; ฟอนต์</span>
                                <span className="text-[10px] bg-teal-950 px-2 py-0.5 rounded text-teal-300 border border-teal-500/30">
                                    {paperOrientation === 'PORTRAIT' ? 'แนวตั้ง' : 'แนวนอน'} • {fontNumeralMode === 'TH_IT9' ? 'เลขไทย' : 'เลขอารบิก'}
                                </span>
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                                <button
                                    type="button"
                                    onClick={() => setPaperOrientation('PORTRAIT')}
                                    className={`p-2.5 rounded-xl border font-bold flex flex-col items-center gap-1 transition ${
                                        paperOrientation === 'PORTRAIT'
                                            ? 'bg-teal-900/80 border-[#98FB98] text-[#98FB98] shadow'
                                            : 'bg-[#0B1325] border-gray-700 text-gray-400 hover:border-gray-600'
                                    }`}
                                >
                                    <div className="w-6 h-8 border-2 border-current rounded-sm opacity-80 flex items-center justify-center text-[8px]">A4</div>
                                    <span>แนวตั้ง (Portrait)</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setPaperOrientation('LANDSCAPE')}
                                    className={`p-2.5 rounded-xl border font-bold flex flex-col items-center gap-1 transition ${
                                        paperOrientation === 'LANDSCAPE'
                                            ? 'bg-teal-900/80 border-[#98FB98] text-[#98FB98] shadow'
                                            : 'bg-[#0B1325] border-gray-700 text-gray-400 hover:border-gray-600'
                                    }`}
                                >
                                    <div className="w-8 h-6 border-2 border-current rounded-sm opacity-80 flex items-center justify-center text-[8px]">A4</div>
                                    <span>แนวนอน (Landscape)</span>
                                </button>
                            </div>

                            {/* ปุ่มเลือกฟอนต์สลับเลขไทย / เลขอารบิก */}
                            <div className="pt-2 border-t border-gray-800 space-y-1.5">
                                <div className="text-gray-300 font-bold flex items-center gap-1.5">
                                    <Type className="w-3.5 h-3.5 text-amber-300" />
                                    <span>รูปแบบฟอนต์และตัวเลขในเอกสาร:</span>
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setFontNumeralMode('TH_IT9')}
                                        className={`p-2 rounded-xl border font-bold text-center transition ${
                                            fontNumeralMode === 'TH_IT9'
                                                ? 'bg-amber-950/70 border-amber-400 text-amber-200 shadow'
                                                : 'bg-[#0B1325] border-gray-700 text-gray-400 hover:border-gray-600'
                                        }`}
                                    >
                                        <div className="text-xs">TH Sarabun IT๙</div>
                                        <div className="text-[10px] opacity-85 mt-0.5">ตัวเลขไทย (๑ ๒ ๓)</div>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setFontNumeralMode('TH_NEW')}
                                        className={`p-2 rounded-xl border font-bold text-center transition ${
                                            fontNumeralMode === 'TH_NEW'
                                                ? 'bg-amber-950/70 border-amber-400 text-amber-200 shadow'
                                                : 'bg-[#0B1325] border-gray-700 text-gray-400 hover:border-gray-600'
                                        }`}
                                    >
                                        <div className="text-xs">TH Sarabun New</div>
                                        <div className="text-[10px] opacity-85 mt-0.5">เลขอารบิก (1 2 3)</div>
                                    </button>
                                </div>
                            </div>

                            {/* สถานะลายน้ำท้ายกระดาษ (ตัดออกอัตโนมัติเมื่ออัปเกรด Pro / Premium) */}
                            <div className="pt-2 border-t border-gray-800 space-y-1.5">
                                <div className="flex items-center justify-between">
                                    <span className="text-gray-300 font-bold flex items-center gap-1.5">
                                        <Crown className="w-3.5 h-3.5 text-amber-300" />
                                        <span>ลายน้ำท้ายกระดาษ:</span>
                                    </span>
                                    <span
                                        className={`text-[10px] px-2 py-0.5 rounded font-bold border ${
                                            isProOrPremium
                                                ? 'bg-emerald-950 border-emerald-500/40 text-emerald-300'
                                                : 'bg-slate-900 border-slate-700 text-slate-300'
                                        }`}
                                    >
                                        {isProOrPremium ? 'Pro / Premium (ซ่อนอัตโนมัติ)' : 'แผนพื้นฐาน (แสดงลายน้ำ)'}
                                    </span>
                                </div>
                                {!isProOrPremium && (
                                    <label className="inline-flex items-center gap-2 text-[11px] text-gray-400 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={previewHideWatermark}
                                            onChange={e => setPreviewHideWatermark(e.target.checked)}
                                            className="accent-amber-400"
                                        />
                                        <span>จำลองมุมมองเมื่ออัปเกรด Pro / Premium (ซ่อนลายน้ำ)</span>
                                    </label>
                                )}
                            </div>
                        </div>

                        {/* เลือกกลุ่มรายชื่อ */}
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
                                                const nextGrade = e.target.value
                                                setSelectedGrade(nextGrade)
                                                setSelectedRoom(nextGrade === 'ALL' ? 'ALL' : '1')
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
                                            onChange={e => setSelectedGender(e.target.value as 'ALL' | 'ชาย' | 'หญิง')}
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
                                            onChange={e => setSelectedGender(e.target.value as 'ALL' | 'ชาย' | 'หญิง')}
                                            className="bg-[#0B1325] border border-gray-700 rounded-lg px-2 py-1.5 text-amber-200 font-bold"
                                        >
                                            <option value="ALL">เพศ: ทั้งหมด</option>
                                            <option value="ชาย">เฉพาะชาย</option>
                                            <option value="หญิง">เฉพาะหญิง</option>
                                        </select>
                                    </div>

                                    <div className="max-h-40 overflow-y-auto space-y-1 bg-[#0B1325] p-2 rounded-lg border border-gray-800">
                                        {filteredMixedCandidates.slice(0, 50).map((s: any) => {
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

                        {/* 2. ตั้งค่าหัวกระดาษ โลโก้ หัวข้อ และ วันที่ (แยกแถวได้) */}
                        <div className="bg-[#111A2E] border border-teal-500/50 rounded-xl p-4 space-y-3">
                            <div className="font-bold text-sm text-[#98FB98]">2. ตั้งค่าหัวกระดาษ โลโก้ &amp; หัวข้อกิจกรรม</div>

                            <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0B1325] p-2 rounded-lg border border-gray-800">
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
                                    <ImageIcon className="w-3.5 h-3.5" /> โลโก้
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

                            {/* ตั้งค่าเรื่อง / หัวข้อ และ วันที่ (แยกแถวได้) */}
                            <div className="p-3 rounded-lg bg-[#0B1325] border border-gray-800 space-y-3">
                                <div className="flex items-center justify-between">
                                    <span className="font-bold text-amber-300">ตั้งค่าหัวข้อ &amp; วันที่</span>
                                    <div className="flex items-center gap-2">
                                        <label className="inline-flex items-center gap-1 cursor-pointer text-gray-300">
                                            <input
                                                type="checkbox"
                                                checked={includeTopic}
                                                onChange={e => setIncludeTopic(e.target.checked)}
                                                className="accent-teal-400"
                                            />
                                            <span>หัวข้อ</span>
                                        </label>
                                        <label className="inline-flex items-center gap-1 cursor-pointer text-gray-300">
                                            <input
                                                type="checkbox"
                                                checked={includeDate}
                                                onChange={e => setIncludeDate(e.target.checked)}
                                                className="accent-teal-400"
                                            />
                                            <span>วันที่</span>
                                        </label>
                                    </div>
                                </div>

                                {includeTopic && (
                                    <input
                                        type="text"
                                        value={topicText}
                                        onChange={e => setTopicText(e.target.value)}
                                        placeholder="เช่น นักเรียนเข้าร่วมกิจกรรมวันเข้าพรรษา..."
                                        className="w-full bg-[#111A2E] border border-gray-700 rounded-lg px-2 py-1.5 text-white"
                                    />
                                )}

                                {includeDate && (
                                    <input
                                        type="date"
                                        value={activityDate}
                                        onChange={e => setActivityDate(e.target.value)}
                                        className="w-full bg-[#111A2E] border border-gray-700 rounded-lg px-2 py-1.5 text-white"
                                    />
                                )}

                                {includeTopic && includeDate && (
                                    <div className="pt-1 border-t border-gray-800 space-y-1">
                                        <div className="text-gray-400 text-[10px]">รูปแบบการแสดงผล:</div>
                                        <div className="grid grid-cols-2 gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() => setHeaderLayout('SEPARATE_ROWS')}
                                                className={`py-1.5 rounded text-center border font-bold ${
                                                    headerLayout === 'SEPARATE_ROWS'
                                                        ? 'bg-teal-900 border-[#98FB98] text-[#98FB98]'
                                                        : 'bg-[#111A2E] border-gray-700 text-gray-300'
                                                }`}
                                            >
                                                แยกแถว (2 แถว)
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setHeaderLayout('SAME_ROW')}
                                                className={`py-1.5 rounded text-center border font-bold ${
                                                    headerLayout === 'SAME_ROW'
                                                        ? 'bg-teal-900 border-[#98FB98] text-[#98FB98]'
                                                        : 'bg-[#111A2E] border-gray-700 text-gray-300'
                                                }`}
                                            >
                                                ต่อท้ายแถวเดียวกัน
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* ครูที่ปรึกษาและเบอร์โทร */}
                            <div className="p-3 rounded-lg bg-[#0B1325] border border-gray-800 space-y-2">
                                <div className="flex items-center justify-between">
                                    <label className="inline-flex items-center gap-2 cursor-pointer font-bold text-teal-300">
                                        <input
                                            type="checkbox"
                                            checked={showAdvisorRow}
                                            onChange={e => setShowAdvisorRow(e.target.checked)}
                                            className="accent-teal-400"
                                        />
                                        <span>แสดงแถวครูที่ปรึกษา (2 คน)</span>
                                    </label>
                                    {isAdvisorAutoSynced && (
                                        <span className="text-[9px] bg-emerald-950 text-[#98FB98] px-1.5 py-0.5 rounded border border-emerald-500/30">
                                            ดึงจากระบบอัตโนมัติ
                                        </span>
                                    )}
                                </div>

                                {showAdvisorRow && (
                                    <div className="space-y-2 pt-1 text-[11px]">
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

                        {/* 3. การจัดการคอลัมน์ (ความกว้าง และ เพิ่ม/ลด คอลัมน์) */}
                        <div className="bg-[#111A2E] border border-teal-500/50 rounded-xl p-4 space-y-3">
                            <div className="font-bold text-sm text-[#98FB98] flex items-center justify-between">
                                <span>3. จัดการคอลัมน์ตาราง</span>
                                <span className="text-[10px] text-teal-300">
                                    ทั้งหมด {totalColumnCount} คอลัมน์
                                </span>
                            </div>

                            {/* คอลัมน์ 1 & 2 */}
                            <div className="p-2.5 bg-[#0B1325] border border-gray-800 rounded-lg space-y-2">
                                <div className="flex items-center justify-between">
                                    <span className="text-gray-300 font-bold">คอลัมน์ 1: เลขที่</span>
                                    <span className="text-[10px] text-gray-500">Fix ขนาดเหมาะสม ({col1Width}px)</span>
                                </div>
                                <div className="flex items-center justify-between border-t border-gray-800 pt-2">
                                    <label className="inline-flex items-center gap-2 cursor-pointer text-white font-bold">
                                        <input
                                            type="checkbox"
                                            checked={showStudentCode}
                                            onChange={e => setShowStudentCode(e.target.checked)}
                                            className="accent-teal-400"
                                        />
                                        <span>คอลัมน์ 2: เลขประจำตัว</span>
                                    </label>
                                    <span className="text-[10px] text-gray-500">
                                        {showStudentCode ? `แสดง (${col2Width}px)` : 'ซ่อน'}
                                    </span>
                                </div>
                            </div>

                            {/* คอลัมน์ 3: ชื่อ-สกุล (ปรับขนาดได้) */}
                            <div className="p-2.5 bg-[#0B1325] border border-gray-800 rounded-lg space-y-1.5">
                                <div className="flex items-center justify-between">
                                    <span className="font-bold text-white">คอลัมน์ 3: ชื่อ - สกุล</span>
                                    <span className="text-[10px] text-cyan-300 font-mono">กว้าง: {nameColWidth}px</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <input
                                        type="range"
                                        min={150}
                                        max={400}
                                        value={nameColWidth}
                                        onChange={e => setNameColWidth(Number(e.target.value))}
                                        className="w-full accent-teal-400"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setNameColWidth(210)}
                                        className="text-[9px] bg-gray-800 hover:bg-gray-700 px-1.5 py-0.5 rounded text-gray-300 shrink-0"
                                    >
                                        รีเซ็ต (210)
                                    </button>
                                </div>
                            </div>

                            {/* คอลัมน์อื่นๆ (เพิ่ม-ลด, ระบุหัวคอลัมน์, ปรับขนาดอิสระ) */}
                            <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                    <span className="font-bold text-gray-300">คอลัมน์อื่นๆ (ปรับอิสระ):</span>
                                    <div className="flex items-center gap-1.5 text-[10px]">
                                        <button
                                            type="button"
                                            onClick={() => applyColumnPreset('CHECKLIST')}
                                            className="text-cyan-300 hover:underline"
                                        >
                                            เช็กชื่อ
                                        </button>
                                        <span className="text-gray-600">•</span>
                                        <button
                                            type="button"
                                            onClick={() => applyColumnPreset('SCORES')}
                                            className="text-cyan-300 hover:underline"
                                        >
                                            ลงคะแนน
                                        </button>
                                        <span className="text-gray-600">•</span>
                                        <button
                                            type="button"
                                            onClick={() => applyColumnPreset('WEEKLY')}
                                            className="text-cyan-300 hover:underline"
                                        >
                                            จ.-ศ.
                                        </button>
                                    </div>
                                </div>

                                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                                    {extraCols.map((col, idx) => (
                                        <div key={col.id} className="p-2 bg-[#0B1325] border border-gray-800 rounded-lg space-y-1.5">
                                            <div className="flex items-center justify-between gap-2">
                                                <div className="flex items-center gap-1.5 flex-1">
                                                    <span className="text-gray-500 font-mono text-[10px] shrink-0">#{idx + 1}</span>
                                                    <input
                                                        type="text"
                                                        value={col.header}
                                                        onChange={e => handleUpdateExtraCol(idx, 'header', e.target.value)}
                                                        placeholder="หัวคอลัมน์"
                                                        className="w-full bg-[#111A2E] border border-gray-700 rounded px-2 py-0.5 text-white font-bold"
                                                    />
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveExtraColumn(idx)}
                                                    className="p-1 text-red-400 hover:text-red-300 rounded hover:bg-red-950/40"
                                                    title="ลบคอลัมน์"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            </div>

                                            <div className="flex items-center gap-2 text-[10px]">
                                                <span className="text-gray-400 shrink-0">ความกว้าง:</span>
                                                <input
                                                    type="range"
                                                    min={30}
                                                    max={220}
                                                    value={col.width}
                                                    onChange={e => handleUpdateExtraCol(idx, 'width', Number(e.target.value))}
                                                    className="w-full accent-teal-400"
                                                />
                                                <span className="font-mono text-cyan-300 shrink-0 w-8 text-right">{col.width}px</span>
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                <button
                                    type="button"
                                    onClick={handleAddExtraColumn}
                                    className="w-full py-1.5 border border-dashed border-teal-500/50 hover:border-[#98FB98] bg-[#0B1325] hover:bg-teal-950/20 text-[#98FB98] font-bold rounded-lg flex items-center justify-center gap-1.5 transition"
                                >
                                    <Plus className="w-3.5 h-3.5" /> เพิ่มคอลัมน์ (สูงสุด {maxExtraCols} ช่อง)
                                </button>
                            </div>

                            {/* ส่วนท้ายตาราง: ลงนาม */}
                            <div className="space-y-2 pt-2 border-t border-gray-800">
                                <div className="text-gray-300 font-bold">ส่วนท้ายตาราง (เส้นประสำหรับลงนาม):</div>
                                <div className="grid grid-cols-2 gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setSignatureMode('ADVISORS_PAIR')}
                                        className={`p-1.5 rounded-lg border font-bold text-center ${
                                            signatureMode === 'ADVISORS_PAIR'
                                                ? 'bg-teal-900 border-[#98FB98] text-[#98FB98]'
                                                : 'bg-[#0B1325] border-gray-700 text-gray-300'
                                        }`}
                                    >
                                        ครูที่ปรึกษา 2 คน
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setSignatureMode('CUSTOM_ROLE')}
                                        className={`p-1.5 rounded-lg border font-bold text-center ${
                                            signatureMode === 'CUSTOM_ROLE'
                                                ? 'bg-teal-900 border-[#98FB98] text-[#98FB98]'
                                                : 'bg-[#0B1325] border-gray-700 text-gray-300'
                                        }`}
                                    >
                                        ระบุตำแหน่งเอง
                                    </button>
                                </div>

                                {signatureMode === 'CUSTOM_ROLE' && (
                                    <div className="space-y-2 bg-[#0B1325] p-2.5 rounded-lg border border-gray-800">
                                        <div className="flex items-center justify-between mb-1">
                                            <span className="text-gray-400">จำนวนผู้ลงนาม:</span>
                                            <select
                                                value={customSignerCount}
                                                onChange={e => setCustomSignerCount(Number(e.target.value) as 1 | 2)}
                                                className="bg-[#111A2E] border border-gray-700 rounded px-2 py-0.5 text-white"
                                            >
                                                <option value={1}>1 คน (จัดขวา)</option>
                                                <option value={2}>2 คน (ซ้าย - ขวา)</option>
                                            </select>
                                        </div>
                                        <input
                                            type="text"
                                            value={signer1Name}
                                            onChange={e => setSigner1Name(e.target.value)}
                                            placeholder="ชื่อผู้ลงนามคนที่ 1"
                                            className="w-full bg-[#111A2E] border border-gray-700 rounded px-2 py-1 text-white"
                                        />
                                        <input
                                            type="text"
                                            value={signer1Role}
                                            onChange={e => setSigner1Role(e.target.value)}
                                            placeholder="ตำแหน่ง เช่น ครูผู้สอนประจำวิชา"
                                            className="w-full bg-[#111A2E] border border-gray-700 rounded px-2 py-1 text-amber-200"
                                        />
                                        {customSignerCount === 2 && (
                                            <div className="space-y-1.5 pt-1.5 border-t border-gray-800">
                                                <input
                                                    type="text"
                                                    value={signer2Name}
                                                    onChange={e => setSigner2Name(e.target.value)}
                                                    placeholder="ชื่อผู้ลงนามคนที่ 2"
                                                    className="w-full bg-[#111A2E] border border-gray-700 rounded px-2 py-1 text-white"
                                                />
                                                <input
                                                    type="text"
                                                    value={signer2Role}
                                                    onChange={e => setSigner2Role(e.target.value)}
                                                    placeholder="ตำแหน่ง เช่น ครูผู้ควบคุม"
                                                    className="w-full bg-[#111A2E] border border-gray-700 rounded px-2 py-1 text-amber-200"
                                                />
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>

                            <button
                                type="button"
                                onClick={handlePrintRoster}
                                className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 font-bold text-white flex items-center justify-center gap-2 shadow-lg text-sm transition"
                            >
                                <Printer className="w-4 h-4" /> สั่งพิมพ์ใบรายชื่อ A4 / บันทึก PDF
                            </button>
                        </div>
                    </div>

                    {/* ================= พรีวิวกระดาษ A4 ฝั่งขวา (พิมพ์ออกกระดาษตรงนี้) ================= */}
                    <div
                        id="student-roster-preview-scroll"
                        className="lg:col-span-8 lg:max-h-[calc(100dvh-7.5rem)] lg:overflow-y-auto overflow-x-auto pb-8 space-y-2.5 print:max-h-none print:overflow-visible print:w-full print:p-0 print:m-0"
                    >
                        {/* แถบสลับฟอนต์ด่วนเหนือพรีวิว A4 (ซ่อนตอนพิมพ์) */}
                        <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 bg-[#111A2E]/95 backdrop-blur border border-teal-500/40 rounded-xl px-4 py-2 text-xs shadow-lg print:hidden">
                            <span className="text-gray-300 font-medium flex items-center gap-1.5">
                                <Type className="w-4 h-4 text-amber-300" />
                                ฟอนต์เอกสาร:{' '}
                                <strong className="text-[#98FB98]">
                                    {fontNumeralMode === 'TH_IT9' ? 'TH Sarabun IT๙ (เลขไทย)' : 'TH Sarabun New (เลขอารบิก)'}
                                </strong>
                            </span>
                            <div className="flex items-center gap-2">
                                <div className="inline-flex rounded-lg bg-[#0B1325] p-0.5 border border-gray-700">
                                    <button
                                        type="button"
                                        onClick={() => setFontNumeralMode('TH_IT9')}
                                        className={`px-3 py-1 rounded-md font-bold transition ${
                                            fontNumeralMode === 'TH_IT9'
                                                ? 'bg-amber-500 text-slate-950'
                                                : 'text-gray-300 hover:text-white'
                                        }`}
                                    >
                                        เลขไทย (๑ ๒ ๓)
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setFontNumeralMode('TH_NEW')}
                                        className={`px-3 py-1 rounded-md font-bold transition ${
                                            fontNumeralMode === 'TH_NEW'
                                                ? 'bg-amber-500 text-slate-950'
                                                : 'text-gray-300 hover:text-white'
                                        }`}
                                    >
                                        เลขอารบิก (1 2 3)
                                    </button>
                                </div>
                                <button
                                    type="button"
                                    onClick={handlePrintRoster}
                                    className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold inline-flex items-center gap-1"
                                >
                                    <Printer className="w-3.5 h-3.5" /> พิมพ์ A4
                                </button>
                            </div>
                        </div>

                        <article
                            id="student-roster-print-sheet"
                            className={`bg-white text-black shadow-2xl mx-auto p-[1.2cm] flex flex-col justify-between print:shadow-none print:p-0 print:max-w-none print:w-full ${
                                paperOrientation === 'PORTRAIT'
                                    ? 'w-full max-w-[210mm] min-h-[297mm]'
                                    : 'w-full max-w-[297mm] min-h-[210mm]'
                            }`}
                            style={{
                                fontFamily: selectedFontFamily,
                                fontSize: '15pt',
                                lineHeight: 1.25
                            }}
                        >
                            <div>
                                {/* ส่วนหัว: โลโก้ + ชื่อโรงเรียน */}
                                <div className="text-center space-y-0.5 mb-2">
                                    {showLogo && customLogoUrl && (
                                        <img
                                            src={customLogoUrl}
                                            alt="โลโก้โรงเรียน"
                                            className="w-16 h-16 object-contain mx-auto mb-1 print:w-14 print:h-14"
                                        />
                                    )}
                                    <div className="text-[17pt] font-bold">{fmt(schoolName)}</div>

                                    <div className="text-[15pt] font-bold">
                                        {rosterMode === 'ROOM' ? (
                                            <>
                                                รายชื่อนักเรียนชั้น{' '}
                                                {selectedGrade === 'ALL'
                                                    ? 'ทุกระดับชั้น'
                                                    : selectedRoom === 'ALL'
                                                      ? `${fmt(selectedGrade)} (ทุกห้อง)`
                                                      : fmt(`${selectedGrade}/${selectedRoom}`)}{' '}
                                                ปีการศึกษา {fmt(academicYearText)}
                                                {selectedGender !== 'ALL' ? ` (เฉพาะนักเรียน${selectedGender})` : ''}
                                            </>
                                        ) : (
                                            <>
                                                {fmt(customListHeading)} ปีการศึกษา {fmt(academicYearText)}
                                            </>
                                        )}
                                    </div>

                                    {/* แสดงเรื่อง/หัวข้อ และ วันที่ แบบแยกแถวหรือแถวเดียวกัน */}
                                    {includeTopic && includeDate ? (
                                        headerLayout === 'SEPARATE_ROWS' ? (
                                            <div className="space-y-0.5 text-[14pt]">
                                                <div className="font-bold">{fmt(topicText)}</div>
                                                <div className="font-bold">วันที่ {fmt(formatThaiDate(activityDate))}</div>
                                            </div>
                                        ) : (
                                            <div className="text-[14pt] font-bold">
                                                {fmt(topicText)} &nbsp;&nbsp; วันที่ {fmt(formatThaiDate(activityDate))}
                                            </div>
                                        )
                                    ) : (
                                        <>
                                            {includeTopic && <div className="text-[14pt] font-bold">{fmt(topicText)}</div>}
                                            {includeDate && <div className="text-[14pt] font-bold">วันที่ {fmt(formatThaiDate(activityDate))}</div>}
                                        </>
                                    )}

                                    {/* ครูที่ปรึกษา (2 คน) */}
                                    {showAdvisorRow && (advisor1Name || advisor2Name) && (
                                        <div className="text-[13.5pt] pt-0.5 flex flex-wrap items-center justify-center gap-x-6 gap-y-0.5">
                                            {advisor1Name && (
                                                <span>
                                                    <strong className="font-bold">ครูที่ปรึกษา:</strong> {fmt(advisor1Name)}
                                                    {advisor1Phone ? ` โทร. ${fmt(advisor1Phone)}` : ''}
                                                </span>
                                            )}
                                            {advisor2Name && (
                                                <span>
                                                    <strong className="font-bold">{advisor1Name ? 'และ' : 'ครูที่ปรึกษา:'}</strong>{' '}
                                                    {fmt(advisor2Name)}
                                                    {advisor2Phone ? ` โทร. ${fmt(advisor2Phone)}` : ''}
                                                </span>
                                            )}
                                        </div>
                                    )}
                                </div>

                                {/* ตารางรายชื่อนักเรียน */}
                                <table className="w-full border-collapse border border-black text-[13.5pt]">
                                    <thead>
                                        <tr className="bg-gray-100 text-center font-bold">
                                            {/* คอลัมน์ 1: เลขที่ (Fixed) */}
                                            <th className="border border-black py-1 px-1" style={{ width: `${col1Width}px` }}>เลขที่</th>

                                            {/* คอลัมน์ 2: เลขประจำตัว (แสดง/ไม่แสดง) */}
                                            {showStudentCode && (
                                                <th className="border border-black py-1 px-1" style={{ width: `${col2Width}px` }}>เลขประจำตัว</th>
                                            )}

                                            {/* คอลัมน์เสริม: ห้อง (ถ้าเลือกทุกห้อง/คละห้อง) */}
                                            {showRoomColumn && (
                                                <th className="border border-black py-1 px-1 w-16">ห้อง</th>
                                            )}

                                            {/* คอลัมน์ 3: ชื่อ - สกุล (ปรับความกว้างได้) */}
                                            <th className="border border-black py-1 px-2" style={{ width: `${nameColWidth}px` }}>ชื่อ - สกุล</th>

                                            {/* คอลัมน์เสริมอื่นๆ ปรับขนาดอิสระ ระบุหัวเองได้ */}
                                            {extraCols.map(col => (
                                                <th
                                                    key={col.id}
                                                    className="border border-black py-1 px-1 text-center truncate"
                                                    style={{ width: `${col.width}px` }}
                                                >
                                                    {fmt(col.header || '')}
                                                </th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {displayStudents.length === 0 ? (
                                            <tr>
                                                <td
                                                    colSpan={totalColumnCount}
                                                    className="border border-black py-8 text-center text-gray-500"
                                                >
                                                    ไม่พบรายชื่อนักเรียนตามเงื่อนไขที่เลือก
                                                </td>
                                            </tr>
                                        ) : (
                                            displayStudents.map((st: any, idx: number) => (
                                                <tr key={st.id}>
                                                    {/* คอลัมน์ 1: เลขที่ */}
                                                    <td className="border border-black py-0.5 px-1 text-center" style={{ width: `${col1Width}px` }}>
                                                        {fmt(st.seat_no || idx + 1)}
                                                    </td>

                                                    {/* คอลัมน์ 2: เลขประจำตัว */}
                                                    {showStudentCode && (
                                                        <td className="border border-black py-0.5 px-1.5 text-center" style={{ width: `${col2Width}px` }}>
                                                            {st.student_code ? fmt(st.student_code) : '-'}
                                                        </td>
                                                    )}

                                                    {/* คอลัมน์เสริม: ห้อง */}
                                                    {showRoomColumn && (
                                                        <td className="border border-black py-0.5 px-1 text-center w-16">
                                                            {fmt(`${st.grade_level}/${st.room_no}`)}
                                                        </td>
                                                    )}

                                                    {/* คอลัมน์ 3: ชื่อ - สกุล */}
                                                    <td className="border border-black py-0.5 px-2 whitespace-nowrap" style={{ width: `${nameColWidth}px` }}>
                                                        {fmt(`${st.prefix}${st.first_name} ${st.last_name}`)}
                                                    </td>

                                                    {/* คอลัมน์เสริมอื่นๆ */}
                                                    {extraCols.map(col => (
                                                        <td
                                                            key={col.id}
                                                            className="border border-black py-0.5 px-1"
                                                            style={{ width: `${col.width}px` }}
                                                        />
                                                    ))}
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>

                                {/* ส่วนท้ายตาราง: ลงนาม */}
                                {signatureMode === 'ADVISORS_PAIR' ? (
                                    <div className="grid grid-cols-2 gap-8 mt-8 text-center text-[13.5pt]">
                                        <div>
                                            <div>ลงชื่อ......................................................</div>
                                            <div>({fmt(advisor1Name) || '......................................................'})</div>
                                            <div>ครูที่ปรึกษา</div>
                                        </div>
                                        <div>
                                            <div>ลงชื่อ......................................................</div>
                                            <div>({fmt(advisor2Name) || '......................................................'})</div>
                                            <div>ครูที่ปรึกษา</div>
                                        </div>
                                    </div>
                                ) : customSignerCount === 1 ? (
                                    <div className="grid grid-cols-2 gap-8 mt-8 text-center text-[13.5pt]">
                                        <div />
                                        <div>
                                            <div>ลงชื่อ......................................................</div>
                                            <div>({fmt(signer1Name) || '......................................................'})</div>
                                            <div>{fmt(signer1Role) || 'ครูผู้สอนประจำวิชา'}</div>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-2 gap-8 mt-8 text-center text-[13.5pt]">
                                        <div>
                                            <div>ลงชื่อ......................................................</div>
                                            <div>({fmt(signer1Name) || '......................................................'})</div>
                                            <div>{fmt(signer1Role) || 'ครูผู้สอนประจำวิชา'}</div>
                                        </div>
                                        <div>
                                            <div>ลงชื่อ......................................................</div>
                                            <div>({fmt(signer2Name) || '......................................................'})</div>
                                            <div>{fmt(signer2Role) || 'ครูผู้ควบคุม'}</div>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* ลายน้ำชิดขอบล่างกลางหน้า (ซ่อนอัตโนมัติเมื่ออัปเกรดใช้แบบ Pro หรือ Premium) */}
                            {shouldShowWatermark && (
                                <footer
                                    id="student-roster-watermark"
                                    className="mt-8 pt-2 text-center select-none"
                                    style={{
                                        color: '#002B49',
                                        opacity: 0.72,
                                        fontSize: '9.5pt',
                                        letterSpacing: '0.02em'
                                    }}
                                >
                                    <span className="font-bold">NiiVaa SmartSchool</span>{' '}
                                    <span>ระบบบริหารสถานศึกษาอัจฉริยะ</span>{' '}
                                    <span className="mx-1">•</span>{' '}
                                    <span className="font-semibold">POWERED by niivaa.com</span>
                                </footer>
                            )}
                        </article>
                    </div>
                </div>
            )}

            {/* ======================================================================== */}
            {/* SLIDE-OVER DRAWER MANUAL (คู่มือการใช้งาน)                                 */}
            {/* ======================================================================== */}
            {isManualOpen && (
                <div
                    className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex justify-end print:hidden"
                    onClick={() => setIsManualOpen(false)}
                >
                    <aside
                        onClick={e => e.stopPropagation()}
                        className="w-full max-w-xl bg-[#0B1528] border-l border-teal-500/50 h-full flex flex-col shadow-2xl text-white"
                    >
                        <div className="px-5 py-4 bg-[#002B49] border-b border-teal-500/40 flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5">
                                <BookOpen className="w-5 h-5 text-[#98FB98]" />
                                <div>
                                    <h2 className="text-base font-bold text-[#98FB98]">คู่มือการจัดหน้าพิมพ์ใบรายชื่อ A4</h2>
                                    <p className="text-[11px] text-teal-200/80">ระบบรองรับการจัดคอลัมน์อิสระ ฟอนต์เลขไทย/อารบิก และแนวตั้ง-แนวนอน</p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setIsManualOpen(false)}
                                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-gray-300"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto p-5 space-y-3 text-xs">
                            <div className="rounded-xl border border-teal-400/60 bg-[#111A2E] p-4 space-y-2">
                                <h3 className="font-bold text-[#98FB98] text-sm">การสลับฟอนต์เลขไทย / เลขอารบิก</h3>
                                <p className="text-gray-300">
                                    - เลือก <strong>TH Sarabun IT๙</strong>: แสดงผลตัวเลขไทย (๑ ๒ ๓) ทั้งหัวกระดาษ วันที่ เลขที่ และเลขประจำตัว เหมาะสำหรับเอกสารราชการ<br />
                                    - เลือก <strong>TH Sarabun New</strong>: แสดงผลเลขอารบิก (1 2 3) เหมาะสำหรับใบลงคะแนนหรือตารางข้อมูลทั่วไป
                                </p>
                            </div>

                            <div className="rounded-xl border border-teal-400/60 bg-[#111A2E] p-4 space-y-2">
                                <h3 className="font-bold text-[#98FB98] text-sm">การเลือกแนวตั้ง / แนวนอน</h3>
                                <p className="text-gray-300">
                                    - เลือก <strong>แนวตั้ง (Portrait)</strong>: เหมาะสำหรับตารางที่มี 1-6 คอลัมน์เพิ่มเติม<br />
                                    - เลือก <strong>แนวนอน (Landscape)</strong>: เหมาะสำหรับตารางที่ต้องการช่องเพิ่มเติมจำนวนมาก (สูงสุด 16 คอลัมน์ เช่น เช็กชื่อรายสัปดาห์ / ลงคะแนนหลายช่อง)
                                </p>
                            </div>

                            <div className="rounded-xl border border-teal-400/60 bg-[#111A2E] p-4 space-y-2">
                                <h3 className="font-bold text-[#98FB98] text-sm">การสลับและซิงก์ครูที่ปรึกษาอัตโนมัติ</h3>
                                <p className="text-gray-300">
                                    เมื่อเลือกระดับชั้นและห้องเรียนในกล่องกรอง ระบบจะค้นหาและดึงข้อมูลชื่อครูที่ปรึกษาคนที่ 1, คนที่ 2 และเบอร์โทรที่ตั้งค่าไว้ในฐานข้อมูลห้องเรียนขึ้นมาให้อัตโนมัติทันทีโดยไม่ต้องพิมพ์ใหม่
                                </p>
                            </div>

                            <div className="rounded-xl border border-teal-400/60 bg-[#111A2E] p-4 space-y-2">
                                <h3 className="font-bold text-[#98FB98] text-sm">การปรับแต่งความกว้างคอลัมน์</h3>
                                <p className="text-gray-300">
                                    - คอลัมน์ &quot;เลขที่&quot; และ &quot;เลขประจำตัว&quot; ฟิกซ์ขนาดเหมาะสมเพื่อให้ไม่กินพื้นที่<br />
                                    - สามารถซ่อนคอลัมน์ &quot;เลขประจำตัว&quot; ได้เพื่อเพิ่มพื้นที่ให้ช่องอื่น<br />
                                    - สามารถเลื่อนสไลเดอร์ปรับขนาดความกว้างของคอลัมน์ &quot;ชื่อ - สกุล&quot; และคอลัมน์เสริมอื่นๆ ได้อย่างอิสระ
                                </p>
                            </div>
                        </div>

                        <div className="px-5 py-3.5 bg-[#002B49]/60 border-t border-teal-500/30 flex justify-end">
                            <button
                                type="button"
                                onClick={() => setIsManualOpen(false)}
                                className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-gray-200 font-bold"
                            >
                                เข้าใจแล้ว
                            </button>
                        </div>
                    </aside>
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