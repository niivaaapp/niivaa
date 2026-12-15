'use client'

import { useState, useMemo } from 'react'
import Link from 'next/link'
import {
    UploadCloud, Users, Download, CheckCircle2, AlertCircle,
    ArrowLeft, FileSpreadsheet, HelpCircle, BookOpen,
    ChevronDown, X, UserPlus, Trash2
} from 'lucide-react'
import * as XLSX from 'xlsx'
import { importPersonnelData } from './actions'

const HEADER_ALIAS_MAP: Record<string, string> = {
    emp_code: 'emp_code',
    'รหัสพนักงาน': 'emp_code',
    'รหัสบุคลากร': 'emp_code',
    prefix: 'prefix',
    'คำนำหน้า': 'prefix',
    first_name: 'first_name',
    'ชื่อจริง': 'first_name',
    'ชื่อ': 'first_name',
    last_name: 'last_name',
    'นามสกุล': 'last_name',
    'สกุล': 'last_name',
    position_title: 'position_title',
    'ตำแหน่ง': 'position_title',
    academic_standing: 'academic_standing',
    'วิทยฐานะ': 'academic_standing',
    gender: 'gender',
    'เพศ': 'gender',
    phone: 'phone',
    'เบอร์โทรศัพท์': 'phone',
    'เบอร์โทร': 'phone',
    email: 'email',
    'อีเมล': 'email',
    role_name: 'role_name',
    'บทบาทหน้าที่ที่ได้รับมอบหมายหรือแต่งตั้ง': 'role_name',
    'บทบาทหน้าที่': 'role_name',
    'หน้าที่พิเศษ': 'role_name'
}

interface ManualSection {
    id: string
    stepBadge: string
    title: string
    summary: string
    bullets: string[]
    tip?: string
}

const HR_MANUAL_SECTIONS: ManualSection[] = [
    {
        id: 'template-structure',
        stepBadge: 'ขั้นตอนที่ 1',
        title: 'ดาวน์โหลดเทมเพลตและโครงสร้าง 10 คอลัมน์ (A1:J)',
        summary: 'ไฟล์เทมเพลตตรงกับโครงสร้างฐานข้อมูลบุคลากรของระบบ SmartSchool ทั้ง 10 คอลัมน์',
        bullets: [
            'แถวที่ 1 เป็นชื่อคอลัมน์ฐานข้อมูล: emp_code, prefix, first_name, last_name, position_title, academic_standing, gender, phone, email, role_name',
            'แถวที่ 2 เป็นคำอธิบายภาษาไทย (รหัสพนักงาน, คำนำหน้า, ชื่อจริง, นามสกุล, ตำแหน่ง, วิทยฐานะ, เพศ, เบอร์โทรศัพท์, อีเมล, บทบาทหน้าที่ที่ได้รับมอบหมายหรือแต่งตั้ง)',
            'เริ่มกรอกข้อมูลบุคลากรตั้งแต่แถวที่ 3 เป็นต้นไป โดยคอลัมน์ที่ห้ามเว้นว่างคือ emp_code, prefix, first_name และ last_name'
        ],
        tip: 'ห้ามแก้ไขหรือสลับชื่อคอลัมน์ในแถวที่ 1 เพื่อให้ระบบจับคู่ข้อมูลเข้าฐานข้อมูลได้ถูกต้อง'
    },
    {
        id: 'position-and-standing',
        stepBadge: 'ขั้นตอนที่ 2',
        title: 'การกรอกตำแหน่ง (position_title) วิทยฐานะ (academic_standing) และเพศ',
        summary: 'แยกตำแหน่งและวิทยฐานะออกจากกัน เพื่อนำไปแสดงผลบนหัวเอกสารและลายเซ็นได้ถูกต้อง',
        bullets: [
            'position_title: กรอกตำแหน่งหลัก เช่น ผู้อำนวยการ, รองผู้อำนวยการ, ครู, ครูผู้ช่วย, พนักงานราชการ, ครูอัตราจ้าง, ลูกจ้างประจำ, เจ้าหน้าที่ธุรการ',
            'academic_standing: กรอกวิทยฐานะ เช่น ผู้อำนวยการชำนาญการพิเศษ, รองผู้อำนวยการชำนาญการพิเศษ, ครูชำนาญการพิเศษ, ครูชำนาญการ (ตำแหน่งที่ไม่มีวิทยฐานะให้เว้นว่าง)',
            'gender: กรอก "ชาย" หรือ "หญิง" (หากเว้นว่าง ระบบจะตรวจสอบจากคำนำหน้า นาย/เด็กชาย หรือ นาง/นางสาว/เด็กหญิง ให้อัตโนมัติ)'
        ]
    },
    {
        id: 'role-name-keywords',
        stepBadge: 'ขั้นตอนที่ 3',
        title: 'ความสำคัญของคอลัมน์บทบาทหน้าที่ (role_name) ต่อโมดูลอื่นๆ',
        summary: 'ระบบการเงิน พัสดุ แผนงาน และศูนย์การพิมพ์ จะค้นหาผู้ลงนามอัตโนมัติจากคอลัมน์ role_name',
        bullets: [
            'สายผู้บริหาร: ผู้อำนวยการโรงเรียน, รองผู้อำนวยการกลุ่มบริหารวิชาการ, รองผู้อำนวยการกลุ่มบริหารทั่วไป, รองผู้อำนวยการกลุ่มบริหารงบประมาณ, รองผู้อำนวยการกลุ่มบริหารงานบุคคล',
            'สายงานแผนงานและงบประมาณ: หัวหน้างานแผนงาน, เจ้าหน้าที่แผนงาน, หัวหน้างานบริหารงบประมาณ',
            'สายงานการเงินและพัสดุ: หัวหน้าเจ้าหน้าที่, เจ้าหน้าที่พัสดุ, เจ้าหน้าที่การเงิน, เจ้าหน้าที่บัญชี',
            'สามารถดูรายการคำมาตรฐานทั้งหมดได้ในชีตที่ 2 ของไฟล์เทมเพลต'
        ],
        tip: 'ควรใช้ชื่อบทบาทหน้าที่ให้ตรงตามคำมาตรฐานในชีตที่ 2 เพื่อให้บันทึกข้อความ ฎีกา และคำสั่งแต่งตั้งดึงชื่อผู้ลงนามขึ้นอัตโนมัติ'
    },
    {
        id: 'phone-and-email',
        stepBadge: 'ขั้นตอนที่ 4',
        title: 'การกรอกเบอร์โทรศัพท์ อีเมล และการอัปเดตข้อมูลเดิม',
        summary: 'รหัสพนักงาน (emp_code) ใช้เป็นรหัสอ้างอิงหลักสำหรับอัปเดตข้อมูลและผูกบัญชีผู้ใช้',
        bullets: [
            'เบอร์โทรศัพท์ (phone): ตั้งค่ารูปแบบเซลล์เป็นข้อความ (Text) แล้ว เพื่อไม่ให้ Excel ตัดเลข 0 ด้านหน้า',
            'อีเมล (email): ใช้สำหรับสร้างบัญชีเข้าสู่ระบบและเชื่อมกับบัญชี NiiVaa Workspace ของครูแต่ละท่าน',
            'หากนำเข้าไฟล์ที่มี emp_code ตรงกับรหัสเดิมในโรงเรียน ระบบจะอัปเดตข้อมูลล่าสุดให้โดยไม่สร้างรายชื่อซ้ำ'
        ]
    },
    {
        id: 'next-create-users',
        stepBadge: 'ขั้นตอนถัดไป',
        title: 'การสร้างบัญชีเข้าสู่ระบบให้ครูและบุคลากรอัตโนมัติ',
        summary: 'หลังจากนำเข้าข้อมูลบุคลากรเรียบร้อยแล้ว สามารถออกบัญชีล็อกอินให้ทุกคนได้ทันที',
        bullets: [
            'กดปุ่ม "ไปหน้าสร้างบัญชีผู้ใช้งาน" (/smartschool/users)',
            'กดปุ่ม "สร้างบัญชีผู้ใช้งานอัตโนมัติ" ระบบจะสร้างบัญชีจากคอลัมน์ email ที่นำเข้าไว้ให้พร้อมใช้งานทันที'
        ]
    }
]

function normalizeTextCell(val: unknown): string {
    if (val === null || val === undefined) return ''
    const str = String(val).trim()
    if (!str) return ''
    if (/^\d+(\.\d+)?e\+\d+$/i.test(str)) {
        const num = Number(str)
        if (Number.isFinite(num)) return num.toFixed(0)
    }
    return str
}

function inferGenderFromPrefix(prefix: string): string {
    const p = prefix.trim()
    if (!p) return ''
    if (p.startsWith('นาย') || p.startsWith('เด็กชาย') || p.startsWith('ด.ช.')) return 'ชาย'
    if (
        p.startsWith('นาง') ||
        p.startsWith('นางสาว') ||
        p.startsWith('น.ส.') ||
        p.startsWith('เด็กหญิง') ||
        p.startsWith('ด.ญ.')
    ) {
        return 'หญิง'
    }
    return ''
}

export default function ImportPersonnel() {
    const [file, setFile] = useState<File | null>(null)
    const [parsedRows, setParsedRows] = useState<any[]>([])
    const [isUploading, setIsUploading] = useState(false)
    const [uploadStatus, setUploadStatus] = useState<'idle' | 'success' | 'error'>('idle')
    const [statusMessage, setStatusMessage] = useState('')

    // Slide-Over Manual Drawer & Accordion
    const [isManualOpen, setIsManualOpen] = useState(false)
    const [openManualIds, setOpenManualIds] = useState<string[]>([
        'template-structure',
        'role-name-keywords'
    ])

    const toggleManualSection = (id: string) => {
        setOpenManualIds(prev =>
            prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
        )
    }

    // ตรวจสอบรหัสพนักงานซ้ำภายในไฟล์
    const duplicateEmpCodes = useMemo(() => {
        const seen = new Set<string>()
        const dups = new Set<string>()
        parsedRows.forEach(r => {
            const code = String(r.emp_code || '').trim()
            if (!code) return
            if (seen.has(code)) dups.add(code)
            seen.add(code)
        })
        return Array.from(dups)
    }, [parsedRows])

    // สร้างและดาวน์โหลดไฟล์เทมเพลต Excel ตรงตามโครงสร้าง A1:J23
    const handleDownloadTemplate = () => {
        const wb = XLSX.utils.book_new()

        // แถวที่ 1: ชื่อคอลัมน์ A1:J1
        const dbHeaders = [
            'emp_code',
            'prefix',
            'first_name',
            'last_name',
            'position_title',
            'academic_standing',
            'gender',
            'phone',
            'email',
            'role_name'
        ]

        // แถวที่ 2: คำอธิบายภาษาไทย A2:J2
        const thaiDescriptions = [
            'รหัสพนักงาน',
            'คำนำหน้า',
            'ชื่อจริง',
            'นามสกุล',
            'ตำแหน่ง',
            'วิทยฐานะ',
            'เพศ',
            'เบอร์โทรศัพท์',
            'อีเมล',
            'บทบาทหน้าที่ที่ได้รับมอบหมายหรือแต่งตั้ง'
        ]

        // แถวที่ 3 เป็นต้นไป: ตัวอย่างข้อมูลตามรูปแบบ T001 - T010
        const sampleRows = [
            [
                'T001',
                'นาย',
                'น้อมนำ',
                'พัฒนา',
                'ผู้อำนวยการ',
                'ผู้อำนวยการชำนาญการพิเศษ',
                'ชาย',
                '0811234561',
                'director@school.ac.th',
                'ผู้อำนวยการโรงเรียน'
            ],
            [
                'T002',
                'นาง',
                'งามตา',
                'หวานวจี',
                'รองผู้อำนวยการ',
                'รองผู้อำนวยการชำนาญการพิเศษ',
                'หญิง',
                '0811234562',
                'deputy.acad@school.ac.th',
                'รองผู้อำนวยการกลุ่มบริหารวิชาการ'
            ],
            [
                'T003',
                'นาย',
                'เพียรทำ',
                'นำผลดี',
                'รองผู้อำนวยการ',
                'รองผู้อำนวยการชำนาญการพิเศษ',
                'ชาย',
                '0811234563',
                'deputy.gen@school.ac.th',
                'รองผู้อำนวยการกลุ่มบริหารทั่วไป'
            ],
            [
                'T004',
                'นาง',
                'ซื่อตรง',
                'คงคุณธรรม',
                'รองผู้อำนวยการ',
                'รองผู้อำนวยการชำนาญการพิเศษ',
                'หญิง',
                '0811234564',
                'deputy.budget@school.ac.th',
                'รองผู้อำนวยการกลุ่มบริหารงบประมาณ'
            ],
            [
                'T005',
                'นาง',
                'มุ่งงาน',
                'การกุศล',
                'รองผู้อำนวยการ',
                'รองผู้อำนวยการชำนาญการพิเศษ',
                'หญิง',
                '0811234565',
                'deputy.hr@school.ac.th',
                'รองผู้อำนวยการกลุ่มบริหารงานบุคคล'
            ],
            [
                'T006',
                'นาง',
                'หมั่นเพียร',
                'เรียนรู้ไว',
                'ครู',
                'ครูชำนาญการ',
                'หญิง',
                '0811234566',
                'plan.head@school.ac.th',
                'หัวหน้างานแผนงาน'
            ],
            [
                'T007',
                'นาย',
                'ซื่อสัตย์',
                'จัดระเบียบ',
                'ครู',
                'ครูชำนาญการ',
                'ชาย',
                '0811234567',
                'proc.head@school.ac.th',
                'หัวหน้าเจ้าหน้าที่'
            ],
            [
                'T008',
                'นางสาว',
                'จรรยา',
                'ราษฎร์ชื่นชม',
                'ครูผู้ช่วย',
                '',
                'หญิง',
                '0811234568',
                'proc.staff@school.ac.th',
                'เจ้าหน้าที่พัสดุ'
            ],
            [
                'T009',
                'นาย',
                'เปิดเผย',
                'เลยความเท็จ',
                'พนักงานราชการ',
                '',
                'ชาย',
                '0811234569',
                'finance.staff@school.ac.th',
                'เจ้าหน้าที่การเงิน'
            ],
            [
                'T010',
                'นางสาว',
                'ตั้งใจ',
                'ใฝ่ทำดี',
                'เจ้าหน้าที่ธุรการ',
                '',
                'หญิง',
                '0811234570',
                'admin.staff@school.ac.th',
                'เจ้าหน้าที่ธุรการ'
            ]
        ]

        const wsData = [dbHeaders, thaiDescriptions, ...sampleRows]
        const ws1 = XLSX.utils.aoa_to_sheet(wsData)

        // บังคับคอลัมน์ emp_code (0) และ phone (7) เป็น Text เพื่อไม่ให้ตัดเลข 0 ด้านหน้า
        for (let r = 2; r < wsData.length; r++) {
            for (const c of [0, 7]) {
                const cellRef = XLSX.utils.encode_cell({ r, c })
                if (ws1[cellRef]) {
                    ws1[cellRef].t = 's'
                    ws1[cellRef].z = '@'
                }
            }
        }

        ws1['!cols'] = [
            { wch: 14 }, // A: emp_code
            { wch: 12 }, // B: prefix
            { wch: 18 }, // C: first_name
            { wch: 20 }, // D: last_name
            { wch: 20 }, // E: position_title
            { wch: 28 }, // F: academic_standing
            { wch: 10 }, // G: gender
            { wch: 16 }, // H: phone
            { wch: 26 }, // I: email
            { wch: 38 }  // J: role_name
        ]
        XLSX.utils.book_append_sheet(wb, ws1, 'ข้อมูลบุคลากร')

        // ชีตที่ 2: คู่มือคำมาตรฐานสำหรับ position_title, academic_standing และ role_name
        const refRows = [
            {
                'กลุ่มงาน / สายงาน': 'ผู้บริหารสถานศึกษา',
                'ตัวอย่าง position_title': 'ผู้อำนวยการ / รองผู้อำนวยการ',
                'คำมาตรฐาน role_name (มีผลต่อการดึงผู้ลงนามเอกสาร)': 'ผู้อำนวยการโรงเรียน / รองผู้อำนวยการกลุ่มบริหารวิชาการ / รองผู้อำนวยการกลุ่มบริหารทั่วไป / รองผู้อำนวยการกลุ่มบริหารงบประมาณ / รองผู้อำนวยการกลุ่มบริหารงานบุคคล'
            },
            {
                'กลุ่มงาน / สายงาน': 'งานบริหารวิชาการ',
                'ตัวอย่าง position_title': 'ครู / ครูผู้ช่วย',
                'คำมาตรฐาน role_name (มีผลต่อการดึงผู้ลงนามเอกสาร)': 'หัวหน้ากลุ่มบริหารวิชาการ / หัวหน้างานกิจกรรมพัฒนาผู้เรียน / หัวหน้างานกิจกรรมลูกเสือ / หัวหน้ากลุ่มสาระการเรียนรู้... / หัวหน้างานระบบดูแลช่วยเหลือนักเรียน'
            },
            {
                'กลุ่มงาน / สายงาน': 'งานแผนงานและงบประมาณ',
                'ตัวอย่าง position_title': 'ครู / ครูอัตราจ้าง',
                'คำมาตรฐาน role_name (มีผลต่อการดึงผู้ลงนามเอกสาร)': 'หัวหน้างานแผนงาน / เจ้าหน้าที่แผนงาน / หัวหน้างานบริหารงบประมาณ'
            },
            {
                'กลุ่มงาน / สายงาน': 'งานการเงินและพัสดุ',
                'ตัวอย่าง position_title': 'ครู / ครูผู้ช่วย / พนักงานราชการ',
                'คำมาตรฐาน role_name (มีผลต่อการดึงผู้ลงนามเอกสาร)': 'หัวหน้าเจ้าหน้าที่ / เจ้าหน้าที่พัสดุ / เจ้าหน้าที่การเงิน / เจ้าหน้าที่บัญชี'
            },
            {
                'กลุ่มงาน / สายงาน': 'งานบริหารทั่วไปและธุรการ',
                'ตัวอย่าง position_title': 'ครู / ลูกจ้างประจำ / เจ้าหน้าที่ธุรการ',
                'คำมาตรฐาน role_name (มีผลต่อการดึงผู้ลงนามเอกสาร)': 'หัวหน้างานอาคารสถานที่ / เจ้าหน้าที่อาคารสถานที่ / เจ้าหน้าที่ธุรการ'
            }
        ]
        const ws2 = XLSX.utils.json_to_sheet(refRows)
        ws2['!cols'] = [{ wch: 26 }, { wch: 32 }, { wch: 68 }]
        XLSX.utils.book_append_sheet(wb, ws2, 'คู่มือตำแหน่งและบทบาทหน้าที่')

        XLSX.writeFile(wb, 'NiiVaa_SmartSchool_HR_Import_Template.xlsx')
    }

    const parseExcelFile = (selectedFile: File) => {
        const reader = new FileReader()
        reader.onload = (e) => {
            try {
                const data = e.target?.result
                const workbook = XLSX.read(data, { type: 'array' })
                const sheetName =
                    workbook.SheetNames.find(n => n.includes('บุคลากร')) || workbook.SheetNames[0]
                const worksheet = workbook.Sheets[sheetName]

                const rawRows = XLSX.utils.sheet_to_json<any[]>(worksheet, { header: 1, defval: '' })

                if (rawRows.length < 2) {
                    throw new Error('รูปแบบไฟล์ไม่ถูกต้อง หรือไม่มีข้อมูลบุคลากรในตาราง')
                }

                // แปลงหัวคอลัมน์แถวที่ 1 รองรับทั้งชื่อฟิลด์อังกฤษ (emp_code...role_name) และภาษาไทย
                const headers = (rawRows[0] as any[]).map(h => {
                    const clean = String(h || '').replace(/\*/g, '').trim()
                    return HEADER_ALIAS_MAP[clean] || clean
                })

                // ตรวจสอบว่าแถวที่ 2 เป็นแถวคำอธิบายภาษาไทย ("รหัสพนักงาน" ฯลฯ) หรือข้อมูลจริง
                const secondRowColA = String(rawRows[1]?.[0] || '').trim()
                const secondRowColB = String(rawRows[1]?.[1] || '').trim()
                const isSecondRowThaiHeader =
                    secondRowColA.includes('รหัสพนักงาน') ||
                    secondRowColA.includes('รหัสบุคลากร') ||
                    secondRowColB.includes('คำนำหน้า')

                const startRowIndex = isSecondRowThaiHeader ? 2 : 1
                const jsonData: any[] = []

                for (let i = startRowIndex; i < rawRows.length; i++) {
                    const row = rawRows[i] as any[]
                    if (!row || row.length === 0) continue

                    const rowData: any = {}
                    headers.forEach((header, index) => {
                        if (!header) return
                        const rawVal = row[index]
                        if (header === 'emp_code' || header === 'phone') {
                            rowData[header] = normalizeTextCell(rawVal)
                        } else {
                            rowData[header] = typeof rawVal === 'string' ? rawVal.trim() : String(rawVal ?? '').trim()
                        }
                    })

                    if (!rowData.emp_code && !rowData.first_name) continue

                    // เติมเพศอัตโนมัติจากคำนำหน้าหากไม่ได้ระบุในคอลัมน์ gender
                    if (!rowData.gender && rowData.prefix) {
                        rowData.gender = inferGenderFromPrefix(rowData.prefix)
                    }

                    jsonData.push({
                        emp_code: rowData.emp_code || '',
                        prefix: rowData.prefix || '',
                        first_name: rowData.first_name || '',
                        last_name: rowData.last_name || '',
                        position_title: rowData.position_title || '',
                        academic_standing: rowData.academic_standing || '',
                        gender: rowData.gender || '',
                        phone: rowData.phone || '',
                        email: rowData.email || '',
                        role_name: rowData.role_name || ''
                    })
                }

                if (jsonData.length === 0) {
                    throw new Error('ไม่พบข้อมูลบุคลากรในไฟล์ (กรุณาตรวจสอบข้อมูลตั้งแต่แถวที่ 3 เป็นต้นไป)')
                }

                setParsedRows(jsonData)
                setUploadStatus('idle')
                setStatusMessage('')
            } catch (error: any) {
                console.error('Parse Error:', error)
                setParsedRows([])
                setUploadStatus('error')
                setStatusMessage(error.message || 'เกิดข้อผิดพลาดในการประมวลผลไฟล์ Excel')
            }
        }
        reader.readAsArrayBuffer(selectedFile)
    }

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const selected = e.target.files?.[0]
        if (selected) {
            setFile(selected)
            setUploadStatus('idle')
            setStatusMessage('')
            parseExcelFile(selected)
        }
    }

    const handleClearFile = () => {
        setFile(null)
        setParsedRows([])
        setUploadStatus('idle')
        setStatusMessage('')
    }

    const handleUpload = async () => {
        if (!file || parsedRows.length === 0) return
        setIsUploading(true)
        setUploadStatus('idle')
        setStatusMessage('')

        try {
            const result = await importPersonnelData(parsedRows)

            if (result.success) {
                setUploadStatus('success')
                setStatusMessage(
                    result.message || `นำเข้าข้อมูลบุคลากรสำเร็จ ${parsedRows.length} รายการ`
                )
            } else {
                throw new Error(result.message || 'นำเข้าข้อมูลไม่สำเร็จ')
            }
        } catch (error: any) {
            console.error('Import Error:', error)
            setUploadStatus('error')
            setStatusMessage(error.message || 'เกิดข้อผิดพลาดในการบันทึกข้อมูลบุคลากร')
        } finally {
            setIsUploading(false)
        }
    }

    return (
        <div className="p-5 md:p-8 max-w-6xl mx-auto w-full text-white space-y-6">
            {/* HEADER */}
            <header className="flex flex-wrap items-center justify-between gap-4 border-b border-teal-500/30 pb-5">
                <div>
                    <Link
                        href="/smartschool/hr"
                        className="inline-flex items-center gap-1.5 text-xs text-teal-300 hover:underline mb-1"
                    >
                        <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้างานบริหารงานบุคคล
                    </Link>
                    <h1 className="text-2xl font-black text-[#98FB98] flex items-center gap-2.5">
                        <Users className="w-6 h-6" /> นำเข้าข้อมูลบุคลากร (HR Excel Import)
                    </h1>
                    <p className="text-xs text-gray-300 mt-1">
                        อัปโหลดไฟล์ Excel โครงสร้าง 10 คอลัมน์ (emp_code ถึง role_name) เพื่อเพิ่มหรืออัปเดตฐานข้อมูลบุคลากรของสถานศึกษา
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Link
                        href="/smartschool/users"
                        className="px-3.5 py-2 rounded-xl border border-teal-500/50 bg-[#111A2E] hover:border-teal-300 text-teal-200 font-bold inline-flex items-center gap-1.5 transition"
                    >
                        <UserPlus className="w-4 h-4" /> ไปหน้าสร้างบัญชีผู้ใช้งาน
                    </Link>
                    <button
                        type="button"
                        onClick={() => setIsManualOpen(true)}
                        className="px-3.5 py-2 rounded-xl border border-sky-400/50 bg-sky-950/70 hover:bg-sky-900/70 text-sky-200 font-bold inline-flex items-center gap-1.5 transition"
                    >
                        <HelpCircle className="w-4 h-4 text-sky-300" /> คู่มือการใช้งาน
                    </button>
                </div>
            </header>

            <div className="space-y-6">
                {/* ขั้นตอนที่ 1: ดาวน์โหลดเทมเพลต Excel */}
                <div className="bg-[#111A2E] border border-teal-500/40 rounded-2xl p-6 shadow-xl">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-start gap-4">
                            <div className="p-3 bg-teal-500/15 border border-teal-400/30 rounded-xl text-[#98FB98] shrink-0">
                                <FileSpreadsheet className="w-6 h-6" />
                            </div>
                            <div className="space-y-1">
                                <h2 className="text-base font-bold text-white">
                                    ขั้นตอนที่ 1: เตรียมข้อมูลบุคลากรตามไฟล์เทมเพลต (10 คอลัมน์ A–J)
                                </h2>
                                <p className="text-xs text-gray-300 leading-relaxed">
                                    ประกอบด้วยคอลัมน์ <code className="text-amber-300">emp_code</code>,{' '}
                                    <code className="text-amber-300">prefix</code>,{' '}
                                    <code className="text-amber-300">first_name</code>,{' '}
                                    <code className="text-amber-300">last_name</code>,{' '}
                                    <code className="text-amber-300">position_title</code>,{' '}
                                    <code className="text-amber-300">academic_standing</code>,{' '}
                                    <code className="text-amber-300">gender</code>,{' '}
                                    <code className="text-amber-300">phone</code>,{' '}
                                    <code className="text-amber-300">email</code> และ{' '}
                                    <code className="text-amber-300">role_name</code>
                                </p>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={handleDownloadTemplate}
                            className="inline-flex items-center justify-center gap-2 bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/60 px-5 py-2.5 rounded-xl text-xs font-bold transition shadow shrink-0"
                        >
                            <Download className="w-4 h-4" /> ดาวน์โหลดเทมเพลต Excel (.xlsx)
                        </button>
                    </div>
                </div>

                {/* ขั้นตอนที่ 2: อัปโหลดและพรีวิวข้อมูล */}
                <div className="bg-[#111A2E] border border-teal-500/50 rounded-2xl p-6 md:p-8 shadow-xl relative overflow-hidden space-y-5">
                    <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-teal-500 via-emerald-400 to-amber-400" />

                    <div className="flex items-center justify-between gap-4">
                        <div className="flex items-start gap-4">
                            <div className="p-3 bg-emerald-500/15 border border-emerald-400/30 rounded-xl text-[#98FB98] shrink-0">
                                <UploadCloud className="w-6 h-6" />
                            </div>
                            <div>
                                <h2 className="text-base font-bold text-white mb-0.5">
                                    ขั้นตอนที่ 2: อัปโหลดไฟล์ Excel เข้าระบบ
                                </h2>
                                <p className="text-xs text-gray-400">
                                    รองรับไฟล์ .xlsx, .xls และ .csv (อ่านหัวคอลัมน์แถวที่ 1, คำอธิบายแถวที่ 2 และข้อมูลตั้งแต่แถวที่ 3)
                                </p>
                            </div>
                        </div>

                        {file && (
                            <button
                                type="button"
                                onClick={handleClearFile}
                                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-gray-300 text-xs inline-flex items-center gap-1"
                            >
                                <Trash2 className="w-3.5 h-3.5" /> ล้างไฟล์
                            </button>
                        )}
                    </div>

                    <div className="border-2 border-dashed border-teal-500/50 hover:border-[#98FB98] bg-[#0B1325] rounded-xl p-8 text-center transition-colors relative group">
                        <input
                            type="file"
                            accept=".xlsx, .xls, .csv"
                            onChange={handleFileChange}
                            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                        />
                        <UploadCloud className="w-11 h-11 text-teal-400 group-hover:text-[#98FB98] mx-auto mb-3 transition-colors" />

                        {file ? (
                            <div className="space-y-1">
                                <div className="text-[#98FB98] font-bold text-sm">
                                    เลือกไฟล์แล้ว: {file.name}
                                </div>
                                <div className="text-xs text-gray-400">
                                    พบข้อมูลบุคลากรพร้อมนำเข้า {parsedRows.length} รายการ (คลิกเพื่อเปลี่ยนไฟล์)
                                </div>
                            </div>
                        ) : (
                            <div>
                                <p className="text-gray-200 font-bold text-sm mb-1">
                                    คลิกที่นี่เพื่อเลือกไฟล์ Excel หรือลากไฟล์มาวาง
                                </p>
                                <p className="text-xs text-gray-400">
                                    ไฟล์ NiiVaa_SmartSchool_HR_Import_Template.xlsx
                                </p>
                            </div>
                        )}
                    </div>

                    {/* แจ้งเตือนหากพบรหัสพนักงานซ้ำในไฟล์ */}
                    {duplicateEmpCodes.length > 0 && (
                        <div className="bg-amber-500/10 border border-amber-400/50 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-amber-200">
                            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
                            <div>
                                <strong>พบรหัสพนักงาน (emp_code) ซ้ำกันในไฟล์:</strong>{' '}
                                {duplicateEmpCodes.join(', ')} — กรุณาแก้ไขไม่ให้ซ้ำกันก่อนกดยืนยันนำเข้า
                            </div>
                        </div>
                    )}

                    {/* ตารางพรีวิวข้อมูล 10 คอลัมน์ก่อนยืนยันนำเข้า */}
                    {parsedRows.length > 0 && (
                        <div className="space-y-2">
                            <div className="flex items-center justify-between text-xs">
                                <span className="font-bold text-teal-300">
                                    ตัวอย่างข้อมูลที่จะนำเข้า ({parsedRows.length} รายการ)
                                </span>
                                <span className="text-gray-400">แสดงสูงสุด 50 รายการแรก</span>
                            </div>

                            <div className="max-h-80 overflow-auto border border-gray-800 rounded-xl bg-[#0B1325]">
                                <table className="w-full text-xs text-left border-collapse">
                                    <thead className="bg-[#002B49] text-teal-200 sticky top-0">
                                        <tr>
                                            <th className="p-2.5">รหัส</th>
                                            <th className="p-2.5">ชื่อ - นามสกุล</th>
                                            <th className="p-2.5">ตำแหน่ง</th>
                                            <th className="p-2.5">วิทยฐานะ</th>
                                            <th className="p-2.5 text-center">เพศ</th>
                                            <th className="p-2.5">เบอร์โทรศัพท์</th>
                                            <th className="p-2.5">อีเมล</th>
                                            <th className="p-2.5">บทบาทหน้าที่ (role_name)</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-800">
                                        {parsedRows.slice(0, 50).map((row, idx) => {
                                            const isDup = duplicateEmpCodes.includes(String(row.emp_code || '').trim())
                                            return (
                                                <tr
                                                    key={idx}
                                                    className={isDup ? 'bg-amber-950/30' : 'hover:bg-[#111A2E]/70'}
                                                >
                                                    <td className="p-2.5 font-mono font-bold text-cyan-300">
                                                        {row.emp_code || '-'}
                                                    </td>
                                                    <td className="p-2.5 font-medium text-white whitespace-nowrap">
                                                        {row.prefix}{row.first_name} {row.last_name}
                                                    </td>
                                                    <td className="p-2.5 text-gray-200 whitespace-nowrap">
                                                        {row.position_title || '-'}
                                                    </td>
                                                    <td className="p-2.5 text-gray-300 whitespace-nowrap">
                                                        {row.academic_standing || '-'}
                                                    </td>
                                                    <td className="p-2.5 text-center text-gray-300">
                                                        {row.gender || '-'}
                                                    </td>
                                                    <td className="p-2.5 font-mono text-gray-300">
                                                        {row.phone || '-'}
                                                    </td>
                                                    <td className="p-2.5 text-teal-200/90">
                                                        {row.email || '-'}
                                                    </td>
                                                    <td className="p-2.5 text-amber-200">
                                                        {row.role_name || '-'}
                                                    </td>
                                                </tr>
                                            )
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* สถานะผลลัพธ์การนำเข้า */}
                    {uploadStatus === 'success' && (
                        <div className="bg-emerald-500/15 border border-emerald-400/50 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#98FB98]">
                            <div className="flex items-center gap-2.5">
                                <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-400" />
                                <p className="font-bold">{statusMessage}</p>
                            </div>
                            <Link
                                href="/smartschool/users"
                                className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold inline-flex items-center gap-1.5"
                            >
                                <UserPlus className="w-3.5 h-3.5" /> ไปออกบัญชีผู้ใช้งานต่อ
                            </Link>
                        </div>
                    )}

                    {uploadStatus === 'error' && (
                        <div className="bg-red-500/10 border border-red-500/40 rounded-xl p-4 flex gap-3 text-xs text-red-300">
                            <AlertCircle className="w-5 h-5 shrink-0 text-red-400" />
                            <p>เกิดข้อผิดพลาด: {statusMessage}</p>
                        </div>
                    )}

                    <div className="pt-2 flex justify-end">
                        <button
                            type="button"
                            onClick={handleUpload}
                            disabled={!file || parsedRows.length === 0 || isUploading || duplicateEmpCodes.length > 0}
                            className="flex items-center gap-2 bg-gradient-to-r from-teal-600 to-emerald-600 border border-[#98FB98]/60 hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed text-white px-7 py-3 rounded-xl text-xs font-bold shadow-lg transition-all"
                        >
                            {isUploading
                                ? 'กำลังประมวลผลและบันทึกข้อมูล...'
                                : `ยืนยันการนำเข้าข้อมูลบุคลากร (${parsedRows.length} รายการ)`}
                        </button>
                    </div>
                </div>
            </div>

            {/* ======================================================================== */}
            {/* SLIDE-OVER DRAWER MANUAL (คู่มือการใช้งานแบบ Accordion ด้านขวา)           */}
            {/* ======================================================================== */}
            {isManualOpen && (
                <div
                    className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex justify-end"
                    onClick={() => setIsManualOpen(false)}
                >
                    <aside
                        onClick={e => e.stopPropagation()}
                        className="w-full max-w-xl bg-[#0B1528] border-l border-teal-500/50 h-full flex flex-col shadow-2xl text-white"
                    >
                        {/* Drawer Header */}
                        <div className="px-5 py-4 bg-[#002B49] border-b border-teal-500/40 flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5">
                                <div className="w-9 h-9 rounded-xl bg-teal-500/20 border border-teal-400/50 flex items-center justify-center text-[#98FB98]">
                                    <BookOpen className="w-5 h-5" />
                                </div>
                                <div>
                                    <h2 className="text-base font-bold text-[#98FB98]">
                                        คู่มือนำเข้าข้อมูลบุคลากร (HR Import)
                                    </h2>
                                    <p className="text-[11px] text-teal-200/80">
                                        คำแนะนำการเตรียมไฟล์ Excel 10 คอลัมน์ และการกำหนดบทบาทหน้าที่
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setIsManualOpen(false)}
                                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-gray-300 hover:text-white"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Quick Action Bar */}
                        <div className="px-5 py-3 bg-[#111A2E] border-b border-gray-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <button
                                type="button"
                                onClick={handleDownloadTemplate}
                                className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 font-bold inline-flex items-center gap-1.5"
                            >
                                <Download className="w-3.5 h-3.5" /> ดาวน์โหลดเทมเพลต Excel
                            </button>

                            <div className="flex items-center gap-2 text-[11px]">
                                <button
                                    type="button"
                                    onClick={() => setOpenManualIds(HR_MANUAL_SECTIONS.map(s => s.id))}
                                    className="text-teal-300 hover:underline"
                                >
                                    ขยายทั้งหมด
                                </button>
                                <span className="text-gray-600">|</span>
                                <button
                                    type="button"
                                    onClick={() => setOpenManualIds([])}
                                    className="text-gray-400 hover:underline"
                                >
                                    พับทั้งหมด
                                </button>
                            </div>
                        </div>

                        {/* Accordion Content */}
                        <div className="flex-1 overflow-y-auto p-5 space-y-3 text-xs">
                            {HR_MANUAL_SECTIONS.map(sec => {
                                const isOpen = openManualIds.includes(sec.id)
                                return (
                                    <div
                                        key={sec.id}
                                        className={`rounded-xl border transition ${
                                            isOpen
                                                ? 'border-teal-400/60 bg-[#111A2E]'
                                                : 'border-gray-800 bg-[#111A2E]/60 hover:border-gray-700'
                                        }`}
                                    >
                                        <button
                                            type="button"
                                            onClick={() => toggleManualSection(sec.id)}
                                            className="w-full px-4 py-3.5 flex items-start justify-between gap-3 text-left"
                                        >
                                            <div className="space-y-1">
                                                <span className="inline-block px-2 py-0.5 rounded bg-teal-950 border border-teal-500/40 text-[10px] font-bold text-[#98FB98]">
                                                    {sec.stepBadge}
                                                </span>
                                                <div className="text-sm font-bold text-white leading-snug">
                                                    {sec.title}
                                                </div>
                                                <p className="text-[11px] text-gray-400">{sec.summary}</p>
                                            </div>
                                            <ChevronDown
                                                className={`w-4 h-4 text-teal-300 shrink-0 mt-1 transition-transform duration-200 ${
                                                    isOpen ? 'rotate-180' : ''
                                                }`}
                                            />
                                        </button>

                                        {isOpen && (
                                            <div className="px-4 pb-4 pt-1 border-t border-gray-800/80 space-y-2.5 text-gray-200 leading-relaxed">
                                                <ul className="space-y-1.5">
                                                    {sec.bullets.map((b, idx) => (
                                                        <li key={idx} className="flex items-start gap-2">
                                                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                                                            <span>{b}</span>
                                                        </li>
                                                    ))}
                                                </ul>

                                                {sec.tip && (
                                                    <div className="rounded-lg border border-amber-400/40 bg-amber-500/10 p-2.5 text-[11px] text-amber-200">
                                                        <strong>คำแนะนำเพิ่มเติม:</strong> {sec.tip}
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                )
                            })}
                        </div>

                        {/* Drawer Footer */}
                        <div className="px-5 py-3.5 bg-[#002B49]/60 border-t border-teal-500/30 flex items-center justify-between text-xs">
                            <Link
                                href="/smartschool/users"
                                className="px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-bold inline-flex items-center gap-1.5"
                            >
                                <UserPlus className="w-3.5 h-3.5" /> ไปหน้าจัดการผู้ใช้งาน
                            </Link>
                            <button
                                type="button"
                                onClick={() => setIsManualOpen(false)}
                                className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-gray-200 font-bold"
                            >
                                ปิดคู่มือ
                            </button>
                        </div>
                    </aside>
                </div>
            )}
        </div>
    )
}