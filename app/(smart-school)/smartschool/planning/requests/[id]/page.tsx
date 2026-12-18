'use client'

import { useState, useEffect } from 'react'
import { useParams } from 'next/navigation'
import { Printer, Edit3, Save, Settings2, CalendarDays, Plus, Minus, Eye, EyeOff, ArrowLeft, AlertTriangle, Users } from 'lucide-react'
import Link from 'next/link'
import { getActivityRequestById } from '../new/actions'

type SignerKey =
    | 'reqName'
    | 'step1Name'
    | 'step2Name'
    | 'step3Name'
    | 'step4Name'
    | 'step5Name'
    | 'step6Name'

const THAI_SHORT_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
const THAI_FULL_MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม']

const toThaiDate = (dateString?: string | null, shortMonth = true) => {
    if (!dateString) return ''
    const m = String(dateString).match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (!m) {
        const d = new Date(dateString)
        if (isNaN(d.getTime())) return ''
        return `${d.getDate()} ${shortMonth ? THAI_SHORT_MONTHS[d.getMonth()] : THAI_FULL_MONTHS[d.getMonth()]} ${shortMonth ? '' : 'พ.ศ. '}${d.getFullYear() + 543}`
    }
    const day = Number(m[3])
    const monthIdx = Number(m[2]) - 1
    const yearBE = Number(m[1]) + 543
    return `${day} ${shortMonth ? THAI_SHORT_MONTHS[monthIdx] : THAI_FULL_MONTHS[monthIdx]} ${shortMonth ? '' : 'พ.ศ. '}${yearBE}`
}

const toThaiMonthYear = (dateString?: string | null) => {
    if (!dateString) return '........ / ........ / ........'
    const m = String(dateString).match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (!m) return '........ / ........ / ........'
    return `........ / ${THAI_SHORT_MONTHS[Number(m[2]) - 1]} / ${Number(m[1]) + 543}`
}

const addBusinessDays = (dateString: string, daysToAdd: number) => {
    const d = new Date(dateString)
    if (isNaN(d.getTime())) return new Date().toISOString().split('T')[0]
    let added = 0
    while (added < daysToAdd) {
        d.setDate(d.getDate() + 1)
        if (d.getDay() !== 0 && d.getDay() !== 6) added++
    }
    return d.toISOString().split('T')[0]
}

const ThaiBahtText = (num: number): string => {
    if (!num || isNaN(num)) return 'ศูนย์บาทถ้วน'
    const thb = Math.abs(num).toFixed(2).split('.')
    const numText = ['ศูนย์', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า']
    const digitText = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน', 'ล้าน']
    const convertInt = (nStr: string) => {
        let res = ''
        const len = nStr.length
        for (let i = 0; i < len; i++) {
            const d = parseInt(nStr[i], 10)
            const pos = len - i - 1
            if (d !== 0) {
                if (pos % 6 === 0 && d === 1 && len > 1 && i > 0) res += 'เอ็ด'
                else if (pos % 6 === 1 && d === 1) res += ''
                else if (pos % 6 === 1 && d === 2) res += 'ยี่'
                else res += numText[d]
                res += digitText[pos % 6]
                if (pos >= 6 && pos % 6 === 0) res += 'ล้าน'
            }
        }
        return res
    }
    const baht = thb[0]
    const satang = thb[1]
    let result = (Number(baht) === 0 ? 'ศูนย์' : convertInt(baht)) + 'บาท'
    result += Number(satang) === 0 ? 'ถ้วน' : convertInt(satang) + 'สตางค์'
    return result
}

export default function MemoDocumentPreview() {
    const params = useParams()
    const requestId = Array.isArray(params?.id) ? params.id[0] : (params?.id || '')

    const [isLoading, setIsLoading] = useState(true)
    const [loadError, setLoadError] = useState<string | null>(null)
    const [isEditing, setIsEditing] = useState(false)
    const [requestMode, setRequestMode] = useState<1 | 2 | 3>(1)
    const [useThaiNumFont, setUseThaiNumFont] = useState(false)

    const [approvalMode, setApprovalMode] = useState<1 | 2 | 3>(3)
    const [dateMode, setDateMode] = useState<'SAME' | 'NEXT_DAY' | 'SEMI_AUTO' | 'MANUAL'>('NEXT_DAY')
    const [approverMode, setApproverMode] = useState<'DIRECTOR' | 'ACTING'>('DIRECTOR')
    const [actingPositionTitle, setActingPositionTitle] = useState('รองผู้อำนวยการโรงเรียน')
    const [showStep1Box, setShowStep1Box] = useState(true)
    const [showStep4Box, setShowStep4Box] = useState(true)
    const [showBrandInAttachment, setShowBrandInAttachment] = useState(true)
    const [pageConfig, setPageConfig] = useState({ marginTop: 22, marginBottom: 18, marginLeft: 28, marginRight: 20, lineHeight: 1.18 })

    const [candidates, setCandidates] = useState<Array<{ id: string; fullName: string; position: string; isDeputy: boolean }>>([])
    const [docData, setDocData] = useState<any>({
        schoolName: '',
        affiliation: '',
        requestNo: '',
        docNo: 'รอออกเลข',
        docDate: new Date().toISOString().split('T')[0],
        subject: 'ขออนุญาตดำเนินงานตามโครงการ/กิจกรรม และขออนุมัติใช้เงินงบประมาณ',
        to: 'ผู้อำนวยการโรงเรียน',
        reqName: '',
        reqPosition: '',
        reqSubDept: '',
        reqDept: '',
        reqSubDeptRole: '',
        reqDeptRole: '',
        projectName: '',
        activityName: '',
        activityCode: '',
        objective: '',
        location: '',
        target_executives: 0,
        target_teachers: 0,
        target_students: 0,
        target_student_level: '',
        target_others: '',
        target_others_count: 0,
        budgetAllocated: 0,
        budgetRemaining: 0,
        budgetRequested: 0,
        budgetCategory: '',
        startDate: '',
        endDate: '',
        fundingSources: '-',
        mode3Reason: '',
        isRegisteredByPlan: false,
        receiveNo: 'รอรับเรื่อง',
        receiveDate: '',
        materialExpenses: [],
        generalExpenses: [],
        signers: { step1Name: '', step2Name: '', step3Name: '', step4Name: '', step5Name: '', step6Name: '' }
    })

    const [manualDates, setManualDates] = useState({
        step1: docData.docDate,
        step2: docData.docDate,
        step3: docData.docDate,
        step4: docData.docDate,
        step5: docData.docDate,
        step6: docData.docDate
    })
    const [editableDateTexts, setEditableDateTexts] = useState<Record<string, string>>({})

    const syncDateTextsFromMode = (
        mode: 'SAME' | 'NEXT_DAY' | 'SEMI_AUTO' | 'MANUAL',
        baseDate: string,
        mDates: typeof manualDates
    ) => {
        if (mode === 'SAME') {
            const t = toThaiDate(baseDate)
            setEditableDateTexts({ step1: t, step2: t, step3: t, step4: t, step5: t, step6: t })
        } else if (mode === 'NEXT_DAY') {
            const sameT = toThaiDate(baseDate)
            const nextT = toThaiDate(addBusinessDays(baseDate, 1))
            setEditableDateTexts({ step1: sameT, step2: sameT, step3: nextT, step4: nextT, step5: nextT, step6: nextT })
        } else if (mode === 'SEMI_AUTO') {
            const semi = toThaiMonthYear(baseDate)
            setEditableDateTexts({ step1: semi, step2: semi, step3: semi, step4: semi, step5: semi, step6: semi })
        } else {
            setEditableDateTexts({
                step1: toThaiDate(mDates.step1),
                step2: toThaiDate(mDates.step2),
                step3: toThaiDate(mDates.step3),
                step4: toThaiDate(mDates.step4),
                step5: toThaiDate(mDates.step5),
                step6: toThaiDate(mDates.step6)
            })
        }
    }

    useEffect(() => {
        const loadData = async () => {
            if (!requestId) return
            setIsLoading(true)
            setLoadError(null)
            const res = await getActivityRequestById(requestId)

            if (res.success && res.data) {
                const {
                    req,
                    activity,
                    project,
                    employee,
                    school,
                    schoolSettings,
                    expenses,
                    transfers,
                    deptInfo,
                    docNo,
                    remainingBeforeThis,
                    signers,
                    employeeCandidates
                } = res.data

                const materials = expenses
                    .filter((e: any) => e.expense_type === 'MATERIAL')
                    .map((e: any) => ({
                        id: e.id,
                        item_code: e.item_code || '',
                        item_name: e.item_name,
                        brand: e.brand || '',
                        qty: e.qty_a,
                        unit: e.unit_a,
                        unit_price: e.unit_price,
                        total: e.total_price
                    }))
                const generals = expenses
                    .filter((e: any) => e.expense_type === 'GENERAL')
                    .map((e: any) => ({
                        id: e.id,
                        expense_category: e.expense_category,
                        item_name: e.item_name,
                        qty_a: e.qty_a,
                        unit_a: e.unit_a,
                        qty_b: e.qty_b || '',
                        unit_b: e.unit_b || '',
                        unit_price: e.unit_price,
                        total: e.total_price
                    }))

                let fundingText = '-'
                if (transfers && transfers.length > 0) {
                    fundingText = transfers
                        .map((t: any) => `กิจกรรม${t.from_activity?.activity_name || ''} จำนวน ${Number(t.transfer_amount).toLocaleString('th-TH')} บาท`)
                        .join(' และ ')
                    setRequestMode(2)
                }

                const rawSchoolName = String(school?.name || 'โรงเรียน').trim()
                const cleanSchoolName = rawSchoolName.startsWith('โรงเรียน') ? rawSchoolName : `โรงเรียน${rawSchoolName}`
                const affiliation = String(schoolSettings?.educational_service_area || '').trim()
                const docStartDate = req.request_date || new Date().toISOString().split('T')[0]
                const reqFullName = employee
                    ? (employee.full_name?.trim() || `${employee.prefix || ''}${employee.first_name || ''} ${employee.last_name || ''}`.replace(/\s+/g, ' ').trim())
                    : ''

                setCandidates(employeeCandidates || [])
                setDocData({
                    schoolName: cleanSchoolName,
                    affiliation,
                    requestNo: req.request_no || '',
                    docNo: docNo || req.request_no || 'รอออกเลข',
                    docDate: docStartDate,
                    subject: 'ขออนุญาตดำเนินงานตามโครงการ/กิจกรรม และขออนุมัติใช้เงินงบประมาณ',
                    to: `ผู้อำนวยการ${cleanSchoolName}`,
                    reqName: reqFullName,
                    reqPosition: employee?.role_name || employee?.position_title || employee?.academic_standing || 'ครู',
                    reqSubDept: deptInfo?.subdepartment_name || 'งาน...',
                    reqDept: deptInfo?.department_name || 'กลุ่มบริหาร...',
                    reqSubDeptRole: deptInfo?.subdepartment_role_name || (deptInfo?.subdepartment_name ? `หัวหน้า${deptInfo.subdepartment_name}` : 'หัวหน้างาน'),
                    reqDeptRole: deptInfo?.department_name ? `รองผู้อำนวยการ${deptInfo.department_name}` : 'รองผู้อำนวยการกลุ่มบริหาร',
                    projectName: project?.project_name || '-',
                    activityName: activity?.activity_name || '-',
                    activityCode: activity?.activity_code || '-',
                    objective: activity?.objective || 'พัฒนาผู้เรียนให้มีประสิทธิภาพ',
                    location: req.location_name || cleanSchoolName,
                    target_executives: Number(req.target_executives) || 0,
                    target_teachers: Number(req.target_teachers) || 0,
                    target_students: Number(req.target_students) || 0,
                    target_student_level: req.target_student_level || '',
                    target_others: req.target_others || '',
                    target_others_count: Number(req.target_others_count) || 0,
                    budgetAllocated: Number(activity?.budget_allocated) || 0,
                    budgetRemaining: remainingBeforeThis ?? Number(activity?.budget_allocated || 0),
                    budgetRequested: Number(req.requested_budget) || 0,
                    budgetCategory: activity?.fund_type || '-',
                    startDate: req.start_date ? toThaiDate(req.start_date, false) : '-',
                    endDate: req.end_date ? toThaiDate(req.end_date, false) : '',
                    fundingSources: fundingText,
                    mode3Reason: '',
                    isRegisteredByPlan: req.status !== 'DRAFT',
                    receiveNo: req.request_no || (req.status !== 'DRAFT' ? 'รอลงรับ' : '-'),
                    receiveDate: req.planning_timestamp ? toThaiDate(req.planning_timestamp) : (req.status !== 'DRAFT' ? toThaiDate(docStartDate) : '-'),
                    materialExpenses: materials,
                    generalExpenses: generals,
                    signers: {
                        step1Name: signers?.step1Name || '',
                        step2Name: signers?.step2Name || '',
                        step3Name: signers?.step3Name || '',
                        step4Name: signers?.step4Name || '',
                        step5Name: signers?.step5Name || '',
                        step6Name: signers?.step6Name || ''
                    }
                })

                const nextBizDay = addBusinessDays(docStartDate, 1)
                const initManual = {
                    step1: docStartDate,
                    step2: docStartDate,
                    step3: nextBizDay,
                    step4: nextBizDay,
                    step5: nextBizDay,
                    step6: nextBizDay
                }
                setManualDates(initManual)
                syncDateTextsFromMode('NEXT_DAY', docStartDate, initManual)
            } else {
                setLoadError(res.error || 'ไม่พบข้อมูลคำขออนุมัติ')
            }
            setIsLoading(false)
        }
        loadData()
    }, [requestId])

    const handleChangeDateMode = (mode: 'SAME' | 'NEXT_DAY' | 'SEMI_AUTO' | 'MANUAL') => {
        setDateMode(mode)
        syncDateTextsFromMode(mode, docData.docDate, manualDates)
    }

    const handleChangeApproverMode = (nextMode: 'DIRECTOR' | 'ACTING') => {
        setApproverMode(nextMode)
        if (nextMode === 'ACTING') {
            const firstDeputy = candidates.find(c => c.isDeputy)
            if (firstDeputy) {
                setDocData((prev: any) => ({
                    ...prev,
                    signers: { ...prev.signers, step6Name: firstDeputy.fullName }
                }))
            }
        }
    }

    const updateSignerName = (key: SignerKey, value: string) => {
        if (key === 'reqName') {
            const matched = candidates.find(c => c.fullName === value)
            setDocData((prev: any) => ({
                ...prev,
                reqName: value,
                reqPosition: matched?.position || prev.reqPosition
            }))
            return
        }
        setDocData((prev: any) => ({
            ...prev,
            signers: { ...prev.signers, [key]: value }
        }))
    }

    // แสดงชื่อในวงเล็บแบบคลิกแก้ไข/เลือกจากรายชื่อได้ทันทีบนหน้า A4 (ซ่อนกรอบตอนพิมพ์ PDF)
    const renderEditableSignerName = (key: SignerKey, inlineMode = false) => {
        const rawVal = key === 'reqName' ? String(docData.reqName || '') : String(docData.signers?.[key] || '')
        const isMissing = rawVal.trim() === ''
        const displayFallback = isMissing ? '........................................' : rawVal

        const inputToneClass = isMissing
            ? 'bg-amber-50/90 border-b border-dashed border-amber-500 placeholder:text-gray-500'
            : isEditing
                ? 'bg-blue-50/80 border-b border-dashed border-blue-400'
                : 'bg-transparent hover:bg-amber-50/80 focus:bg-amber-50 border-b border-transparent hover:border-dashed hover:border-amber-400 focus:border-dashed focus:border-amber-500'

        const inputEl = (
            <>
                <span className="inline-grid align-baseline items-center print:hidden">
                    <span aria-hidden="true" className="col-start-1 row-start-1 invisible whitespace-pre px-1 min-w-[3.8cm]">
                        {rawVal || 'คลิกเลือก / พิมพ์ชื่อ'}
                    </span>
                    <input
                        type="text"
                        list="request-signer-list"
                        value={rawVal}
                        onChange={e => updateSignerName(key, e.target.value)}
                        placeholder="คลิกเลือก / พิมพ์ชื่อ"
                        title={isMissing ? 'ไม่พบชื่อในระบบ — คลิกเพื่อเลือกหรือพิมพ์ชื่อ' : 'คลิกเพื่อแก้ไขชื่อหรือเลือกจากรายชื่อบุคลากร'}
                        className={`col-start-1 row-start-1 w-full min-w-[3.8cm] px-1 text-center text-black outline-none transition-colors ${isEditing || isMissing ? 'font-bold' : ''} ${inputToneClass}`}
                    />
                </span>
                <span className="hidden print:inline">{displayFallback}</span>
            </>
        )

        if (inlineMode) {
            return (
                <span className={isEditing ? 'text-blue-700 font-bold' : 'font-bold'}>
                    {inputEl}
                </span>
            )
        }
        return inputEl
    }

    const grandTotal = Number(docData.budgetRequested || 0)
    const hasMaterials = docData.materialExpenses.length > 0
    const hasGeneralExpenses = docData.generalExpenses.length > 0
    const totalTargets =
        Number(docData.target_executives || 0) +
        Number(docData.target_teachers || 0) +
        Number(docData.target_students || 0) +
        Number(docData.target_others_count || 0)

    // ซ่อนกล่องความเห็นรอง ผอ. อัตโนมัติหากเป็นบุคคลเดียวกับผู้ลงนามรักษาราชการแทน
    const step6NameClean = String(docData.signers?.step6Name || '').trim()
    const isStep2SameAsActing = approverMode === 'ACTING' && step6NameClean !== '' && step6NameClean === String(docData.signers?.step2Name || '').trim()
    const isStep5SameAsActing = approverMode === 'ACTING' && step6NameClean !== '' && step6NameClean === String(docData.signers?.step5Name || '').trim()

    const approvers = {
        step1: { signerKey: 'step1Name' as SignerKey, title: `ความเห็น${docData.reqSubDeptRole}` },
        step2: { signerKey: 'step2Name' as SignerKey, title: `ความเห็น${docData.reqDeptRole}`, positionStr: `${docData.reqDeptRole}` },
        step3: { signerKey: 'step3Name' as SignerKey, title: 'ความเห็นหัวหน้างานแผนงาน' },
        step4: { signerKey: 'step4Name' as SignerKey, title: 'ความเห็นหัวหน้ากลุ่มบริหารงบประมาณ' },
        step5: { signerKey: 'step5Name' as SignerKey, title: 'ความเห็นรองผู้อำนวยการกลุ่มบริหารงบประมาณ', positionStr: 'รองผู้อำนวยการกลุ่มบริหารงบประมาณ' },
        step6: { signerKey: 'step6Name' as SignerKey, title: `คำสั่ง${docData.to || `ผู้อำนวยการ${docData.schoolName}`}` }
    }

    const renderAutoData = (content: React.ReactNode) => (
        <span className={isEditing ? 'text-blue-700 font-bold bg-blue-50 px-1 rounded transition-colors' : 'font-bold'}>
            {content}
        </span>
    )

    const renderEditable = (field: keyof typeof docData, placeholder = '') => {
        const value = String(docData[field] || '')
        if (!isEditing) return <span>{value}</span>
        return (
            <input
                type="text"
                value={value}
                onChange={e => setDocData((prev: any) => ({ ...prev, [field]: e.target.value }))}
                placeholder={placeholder}
                className="bg-yellow-100 border-b border-yellow-400 text-black px-1 outline-none font-bold focus:bg-yellow-200 transition-colors"
                style={{ width: `${Math.max(value.length * 8.5, 90)}px`, minWidth: '90px' }}
            />
        )
    }

    const renderEditableDate = (stepKey: string) => {
        if (approvalMode === 2) return <div className="mt-1">วันที่ ......./......./.......</div>
        return (
            <div className="mt-1 flex items-center justify-center gap-1.5">
                {isEditing && dateMode === 'MANUAL' && (
                    <button
                        type="button"
                        onClick={() => adjustBusinessDate(stepKey as keyof typeof manualDates, -1)}
                        className="w-5 h-5 bg-gray-200 rounded-full flex items-center justify-center hover:bg-gray-300 print:hidden"
                    >
                        <Minus className="w-3 h-3" />
                    </button>
                )}
                <input
                    type="text"
                    value={editableDateTexts[stepKey] ?? '........../........../..........'}
                    onChange={e => setEditableDateTexts(prev => ({ ...prev, [stepKey]: e.target.value }))}
                    style={{ width: '4.4cm' }}
                    className="text-center bg-amber-50/80 hover:bg-amber-100 focus:bg-amber-100 border-b border-dashed border-amber-400 focus:outline-none print:bg-transparent print:border-none"
                    title="คลิกเพื่อแก้ไขวันที่ได้อย่างอิสระ"
                />
                {isEditing && dateMode === 'MANUAL' && (
                    <button
                        type="button"
                        onClick={() => adjustBusinessDate(stepKey as keyof typeof manualDates, 1)}
                        className="w-5 h-5 bg-gray-200 rounded-full flex items-center justify-center hover:bg-gray-300 print:hidden"
                    >
                        <Plus className="w-3 h-3" />
                    </button>
                )}
            </div>
        )
    }

    const generatePreviewText = (exp: any, idx: number) => {
        let t = `${idx + 1}. ${exp.item_name} `
        if (exp.expense_category === 'TRANSPORT' && exp.unit_a === 'กม.') {
            t += `ระยะทาง ไป-กลับ ${exp.qty_a || 0} ${exp.unit_a}ต่อเที่ยว ` + (exp.unit_b ? `จำนวน ${exp.qty_b || 0} ${exp.unit_b} ` : '') + `อัตรา ${exp.unit_price || 0} บาท/${exp.unit_a} `
        } else {
            if (exp.unit_a) t += `จำนวน ${exp.qty_a || 0} ${exp.unit_a} `
            if (exp.unit_b) t += (exp.unit_a === 'คน' && (exp.unit_b === 'วัน' || exp.unit_b === 'คืน') ? 'คนละ ' : 'จำนวน ') + `${exp.qty_b || 0} ${exp.unit_b} `
            t += `อัตรา ${exp.unit_price || 0} บาท` + (exp.unit_b && exp.unit_a ? `/${exp.unit_b}/${exp.unit_a} ` : exp.unit_b ? `/${exp.unit_b} ` : exp.unit_a && exp.unit_a !== 'งาน' ? `/${exp.unit_a} ` : ' ')
        }
        t += `เป็นเงิน ${Number(exp.total || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท`
        return t
    }

    const adjustBusinessDate = (step: keyof typeof manualDates, direction: 1 | -1) => {
        setManualDates(prev => {
            const stepKeys: (keyof typeof manualDates)[] = ['step1', 'step2', 'step3', 'step4', 'step5', 'step6']
            const stepIndex = stepKeys.indexOf(step)

            const d = new Date(prev[step])
            do {
                d.setDate(d.getDate() + direction)
            } while (d.getDay() === 0 || d.getDay() === 6)

            const newDateStr = d.toISOString().split('T')[0]

            if (direction === -1) {
                const minAllowedDate = stepIndex === 0 ? docData.docDate : prev[stepKeys[stepIndex - 1]]
                if (newDateStr < minAllowedDate) return prev
            }

            const newDates = { ...prev }
            newDates[step] = newDateStr

            if (direction === 1) {
                for (let i = stepIndex + 1; i < stepKeys.length; i++) {
                    if (newDates[stepKeys[i]] < newDates[stepKeys[i - 1]]) {
                        newDates[stepKeys[i]] = newDates[stepKeys[i - 1]]
                    }
                }
            }

            syncDateTextsFromMode('MANUAL', docData.docDate, newDates)
            return newDates
        })
    }

    const ApprovalBox = ({
        title,
        comment,
        signerKey,
        stepKey,
        subTitle
    }: {
        title: string
        comment: string
        signerKey: SignerKey
        stepKey: keyof typeof manualDates
        subTitle?: string
    }) => (
        <div className="flex flex-col text-center text-[15pt] leading-tight break-inside-avoid mt-3">
            <div className="font-bold mb-1 text-left">{title}</div>
            {approvalMode === 1 ? (
                <div className="text-gray-400 my-4 italic border-2 border-dashed border-gray-200 rounded p-2 text-sm">(รอการพิจารณาในระบบ)</div>
            ) : (
                <>
                    <div className="mb-3 text-left ml-4">{comment}</div>
                    <div className="mb-1">(ลงชื่อ)........................................................</div>
                    <div className="flex items-center justify-center flex-wrap gap-0.5">
                        <span>(</span>
                        {renderEditableSignerName(signerKey)}
                        <span>)</span>
                    </div>
                    {subTitle && <div>{subTitle}</div>}
                    {renderEditableDate(stepKey)}
                </>
            )}
        </div>
    )

    const docFontFamily = useThaiNumFont
        ? "'TH Sarabun IT๙', 'TH SarabunIT๙', 'THSarabunIT9', 'TH SarabunPSK', serif"
        : "'TH SarabunPSK', 'TH Sarabun New', serif"

    const pageStyle = {
        fontFamily: docFontFamily,
        paddingTop: `${pageConfig.marginTop}mm`,
        paddingBottom: `${pageConfig.marginBottom}mm`,
        paddingLeft: `${pageConfig.marginLeft}mm`,
        paddingRight: `${pageConfig.marginRight}mm`,
        lineHeight: pageConfig.lineHeight,
        fontSize: '15pt'
    }

    if (isLoading) {
        return <div className="min-h-screen bg-[#0B1528] text-teal-400 flex justify-center items-center font-bold">กำลังโหลดข้อมูลเอกสาร...</div>
    }

    if (loadError) {
        return (
            <div className="min-h-screen bg-[#0B1528] text-white flex flex-col justify-center items-center gap-4 p-6">
                <div className="bg-red-950/70 border border-red-500 rounded-xl p-6 max-w-md text-center space-y-3">
                    <AlertTriangle className="w-10 h-10 text-red-400 mx-auto" />
                    <div className="font-bold text-lg text-red-200">ไม่สามารถโหลดเอกสารได้</div>
                    <div className="text-sm text-gray-300">{loadError}</div>
                    <div className="flex flex-wrap justify-center gap-2 pt-1">
                        <Link
                            href="/smartschool/planning/tracking"
                            className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-700 hover:bg-teal-600 rounded-lg text-sm font-bold"
                        >
                            กลับหน้าติดตามแผนงาน
                        </Link>
                        <Link
                            href="/smartschool/planning/requests/new"
                            className="inline-flex items-center gap-1.5 px-4 py-2 bg-gray-800 hover:bg-gray-700 rounded-lg text-sm"
                        >
                            <ArrowLeft className="w-4 h-4" /> กลับหน้าสร้างคำขอ
                        </Link>
                    </div>
                </div>
            </div>
        )
    }

    const headerSchoolLine = `${docData.schoolName}${docData.affiliation ? `  ${docData.affiliation}` : ''}`
    const materialSum = docData.materialExpenses.reduce((s: number, i: any) => s + Number(i.total || 0), 0)

    return (
        <div className="min-h-screen bg-[#0B1528] p-4 md:p-8 flex flex-col items-center font-sans pb-20 print:bg-white print:p-0">
            {/* รายชื่อบุคลากรสำหรับ autocomplete ใช้ร่วมกันทุกช่องในหน้า A4 และแผงแก้ไข */}
            <datalist id="request-signer-list">
                {candidates.map(c => (
                    <option key={c.id} value={c.fullName}>
                        {c.position ? `${c.fullName} (${c.position})` : c.fullName}
                    </option>
                ))}
            </datalist>

            {/* ================= TOOLBAR ================= */}
            <div className="w-full max-w-[210mm] mb-4 flex flex-col gap-3 bg-[#002B49] p-4 rounded-xl print:hidden shadow-lg border border-[#008080]/50">
                <Link href="/smartschool" className="text-xs text-teal-300 hover:underline flex items-center gap-1 mb-1">
                    <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้าหลัก SmartSchool
                </Link>
                <div className="flex flex-wrap justify-between items-center gap-3">
                    <div className="text-white font-medium flex flex-wrap items-center gap-2.5 text-sm">
                        <span className="text-[#98FB98] font-bold">โหมดเอกสาร:</span>
                        <select value={requestMode} onChange={e => setRequestMode(Number(e.target.value) as 1 | 2 | 3)} className="bg-gray-800 border border-gray-600 focus:border-[#98FB98] text-white rounded px-3 py-1.5 text-xs outline-none">
                            <option value={1}>1: แผนปกติ</option>
                            <option value={2}>2: ขอเพิ่มงบ (โอนงบ)</option>
                            <option value={3}>3: นอกแผน (โอนงบ)</option>
                        </select>
                        {docData.requestNo && (
                            <span className="text-xs bg-[#0B1528] border border-teal-500/50 text-teal-300 px-2.5 py-1 rounded font-mono">
                                รหัสคำขอ: {docData.requestNo}
                            </span>
                        )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Link
                            href={`/smartschool/planning/requests/new?editId=${encodeURIComponent(requestId)}`}
                            className="px-3.5 py-2 bg-teal-700 hover:bg-teal-600 text-white rounded-lg text-xs font-bold border border-[#98FB98]/60 transition-colors flex items-center gap-1.5 shadow"
                        >
                            <Edit3 className="w-3.5 h-3.5 text-[#98FB98]" /> แก้ไขการตั้งค่าคำขอนี้
                        </Link>
                        <Link
                            href="/smartschool/planning/requests/new"
                            className="px-3 py-2 bg-gray-800 hover:bg-gray-700 text-gray-200 rounded-lg text-xs border border-gray-600 transition-colors flex items-center gap-1"
                        >
                            <Plus className="w-3.5 h-3.5" /> สร้างคำขอใหม่
                        </Link>
                        <button
                            type="button"
                            onClick={() => setUseThaiNumFont(p => !p)}
                            className={`px-3 py-2 rounded-lg text-xs font-bold border ${useThaiNumFont ? 'bg-amber-600 border-amber-300 text-white' : 'bg-[#0B1528] border-teal-500/50 text-teal-300'}`}
                        >
                            {useThaiNumFont ? 'เลขไทย' : 'เลขอารบิก'}
                        </button>
                        <button
                            type="button"
                            onClick={() => setIsEditing(prev => !prev)}
                            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-all shadow ${isEditing ? 'bg-[#008080] hover:bg-[#006666]' : 'bg-amber-600 hover:bg-amber-500'} text-white`}
                        >
                            {isEditing ? <><Save className="w-4 h-4" /> ปิดโหมดแก้ไข</> : <><Edit3 className="w-4 h-4" /> โหมดแก้ไขเอกสาร</>}
                        </button>
                        <button
                            type="button"
                            onClick={() => { setIsEditing(false); setTimeout(() => window.print(), 100) }}
                            className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-lg text-xs font-bold transition-all shadow"
                        >
                            <Printer className="w-4 h-4" /> พิมพ์ / PDF
                        </button>
                    </div>
                </div>

                {/* แถบจัดการวันที่ลงนาม */}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-gray-700 text-xs text-white">
                    <span className="text-teal-300 font-bold flex items-center gap-1"><CalendarDays className="w-3.5 h-3.5" /> วันที่ลงนาม:</span>
                    <button type="button" onClick={() => handleChangeDateMode('NEXT_DAY')} className={`px-2.5 py-1 rounded border font-bold ${dateMode === 'NEXT_DAY' ? 'bg-teal-600 border-teal-300' : 'bg-[#0B1528] border-gray-600 text-gray-300'}`}>
                        งานแผนงานลงไป (+1 วันทำการ)
                    </button>
                    <button type="button" onClick={() => handleChangeDateMode('SAME')} className={`px-2.5 py-1 rounded border font-bold ${dateMode === 'SAME' ? 'bg-teal-600 border-teal-300' : 'bg-[#0B1528] border-gray-600 text-gray-300'}`}>
                        วันเดียวกันหมด
                    </button>
                    <button type="button" onClick={() => handleChangeDateMode('SEMI_AUTO')} className={`px-2.5 py-1 rounded border font-bold ${dateMode === 'SEMI_AUTO' ? 'bg-teal-600 border-teal-300' : 'bg-[#0B1528] border-gray-600 text-gray-300'}`}>
                        กึ่งอัตโนมัติ (........ / เดือน / ปี)
                    </button>
                    <button type="button" onClick={() => handleChangeDateMode('MANUAL')} className={`px-2.5 py-1 rounded border font-bold ${dateMode === 'MANUAL' ? 'bg-teal-600 border-teal-300' : 'bg-[#0B1528] border-gray-600 text-gray-300'}`}>
                        ปรับอิสระ (+/-)
                    </button>
                    <span className="text-amber-300 text-[11px] ml-auto">* คลิกที่ชื่อในวงเล็บหรือวันที่บนหน้า A4 เพื่อพิมพ์แก้ไขได้ทุกจุด</span>
                </div>

                {isEditing && (
                    <div className="flex flex-col gap-3 bg-gray-900/60 p-4 rounded-lg border border-gray-700 text-xs text-gray-300">
                        <div className="flex flex-wrap items-center gap-4">
                            <span className="font-bold text-amber-400">สายการอนุมัติ:</span>
                            <label className="flex items-center gap-1.5 cursor-pointer"><input type="radio" name="appMode" checked={approvalMode === 1} onChange={() => setApprovalMode(1)} /> 1. ว่างไว้ (รอระบบ)</label>
                            <label className="flex items-center gap-1.5 cursor-pointer"><input type="radio" name="appMode" checked={approvalMode === 2} onChange={() => setApprovalMode(2)} /> 2. เว้นวันที่ (เซ็นสด)</label>
                            <label className="flex items-center gap-1.5 cursor-pointer"><input type="radio" name="appMode" checked={approvalMode === 3} onChange={() => setApprovalMode(3)} /> 3. พิมพ์วันที่ (Hybrid)</label>

                            <span className="mx-2 text-gray-600">|</span>
                            <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={showStep1Box} onChange={e => setShowStep1Box(e.target.checked)} className="accent-teal-400" /> แสดงหัวหน้างานย่อย</label>
                            <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={showStep4Box} onChange={e => setShowStep4Box(e.target.checked)} className="accent-teal-400" /> แสดงหัวหน้ากลุ่มงบประมาณ</label>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 bg-[#0B1528] p-3 rounded border border-gray-700">
                            <div className="md:col-span-3 font-bold text-[#98FB98] flex items-center gap-1.5">
                                <Users className="w-4 h-4" /> ปรับแก้รายชื่อผู้เสนอ / ผู้ลงนาม &amp; รูปแบบผู้อนุมัติ
                            </div>
                            <div>
                                <label className="text-teal-300 font-bold block mb-0.5">0. ผู้เสนอขออนุญาต</label>
                                <input type="text" list="request-signer-list" value={docData.reqName} onChange={e => updateSignerName('reqName', e.target.value)} className="w-full bg-gray-800 border border-teal-500/60 rounded px-2 py-1 text-white" />
                            </div>
                            <div className="md:col-span-2">
                                <label className="text-teal-300 font-bold block mb-0.5">ตำแหน่งผู้เสนอ</label>
                                <input type="text" value={docData.reqPosition} onChange={e => setDocData((p: any) => ({ ...p, reqPosition: e.target.value }))} className="w-full bg-gray-800 border border-teal-500/60 rounded px-2 py-1 text-white" />
                            </div>
                            <div>
                                <label className="text-gray-400 block mb-0.5">1. {docData.reqSubDeptRole}</label>
                                <input type="text" list="request-signer-list" value={docData.signers.step1Name} onChange={e => updateSignerName('step1Name', e.target.value)} className="w-full bg-gray-800 border border-gray-600 rounded px-2 py-1 text-white" />
                            </div>
                            <div>
                                <label className="text-gray-400 block mb-0.5">2. {docData.reqDeptRole}</label>
                                <input type="text" list="request-signer-list" value={docData.signers.step2Name} onChange={e => updateSignerName('step2Name', e.target.value)} className="w-full bg-gray-800 border border-gray-600 rounded px-2 py-1 text-white" />
                            </div>
                            <div>
                                <label className="text-gray-400 block mb-0.5">3. หัวหน้างานแผนงาน</label>
                                <input type="text" list="request-signer-list" value={docData.signers.step3Name} onChange={e => updateSignerName('step3Name', e.target.value)} className="w-full bg-gray-800 border border-gray-600 rounded px-2 py-1 text-white" />
                            </div>
                            <div>
                                <label className="text-gray-400 block mb-0.5">4. หัวหน้ากลุ่มบริหารงบประมาณ</label>
                                <input type="text" list="request-signer-list" value={docData.signers.step4Name} onChange={e => updateSignerName('step4Name', e.target.value)} className="w-full bg-gray-800 border border-gray-600 rounded px-2 py-1 text-white" />
                            </div>
                            <div>
                                <label className="text-gray-400 block mb-0.5">5. รอง ผอ. กลุ่มบริหารงบประมาณ</label>
                                <input type="text" list="request-signer-list" value={docData.signers.step5Name} onChange={e => updateSignerName('step5Name', e.target.value)} className="w-full bg-gray-800 border border-gray-600 rounded px-2 py-1 text-white" />
                            </div>
                            <div>
                                <label className="text-amber-300 font-bold block mb-0.5">6. โหมดผู้อนุมัติ</label>
                                <select value={approverMode} onChange={e => handleChangeApproverMode(e.target.value as 'DIRECTOR' | 'ACTING')} className="w-full bg-gray-800 border border-amber-500/60 rounded px-2 py-1 text-amber-200 font-bold">
                                    <option value="DIRECTOR">ผู้อำนวยการโรงเรียน</option>
                                    <option value="ACTING">รองผู้อำนวยการ รักษาราชการแทน</option>
                                </select>
                            </div>
                            <div>
                                <label className="text-amber-300 font-bold block mb-0.5">ชื่อผู้ลงนามอนุมัติ</label>
                                <input type="text" list="request-signer-list" value={docData.signers.step6Name} onChange={e => updateSignerName('step6Name', e.target.value)} className="w-full bg-gray-800 border border-amber-500/60 rounded px-2 py-1 text-white font-bold" />
                            </div>
                            {approverMode === 'ACTING' && (
                                <div>
                                    <label className="text-amber-300 block mb-0.5">ตำแหน่งผู้รักษาราชการแทน</label>
                                    <input type="text" value={actingPositionTitle} onChange={e => setActingPositionTitle(e.target.value)} className="w-full bg-gray-800 border border-amber-500/50 rounded px-2 py-1 text-white" />
                                </div>
                            )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-4">
                            <div className="flex items-center gap-3">
                                <span className="font-bold text-teal-400 flex items-center gap-1.5"><Settings2 className="w-4 h-4" /> ขอบกระดาษ (มม.):</span>
                                <label>บน: <input type="number" value={pageConfig.marginTop} onChange={e => setPageConfig({ ...pageConfig, marginTop: Number(e.target.value) })} className="w-12 bg-gray-800 border border-gray-600 rounded px-1 py-0.5 text-center outline-none" /></label>
                                <label>ล่าง: <input type="number" value={pageConfig.marginBottom} onChange={e => setPageConfig({ ...pageConfig, marginBottom: Number(e.target.value) })} className="w-12 bg-gray-800 border border-gray-600 rounded px-1 py-0.5 text-center outline-none" /></label>
                                <label>ซ้าย: <input type="number" value={pageConfig.marginLeft} onChange={e => setPageConfig({ ...pageConfig, marginLeft: Number(e.target.value) })} className="w-12 bg-gray-800 border border-gray-600 rounded px-1 py-0.5 text-center outline-none" /></label>
                                <label>ขวา: <input type="number" value={pageConfig.marginRight} onChange={e => setPageConfig({ ...pageConfig, marginRight: Number(e.target.value) })} className="w-12 bg-gray-800 border border-gray-600 rounded px-1 py-0.5 text-center outline-none" /></label>
                            </div>
                            {hasMaterials && (
                                <button type="button" onClick={() => setShowBrandInAttachment(!showBrandInAttachment)} className="flex items-center gap-1.5 px-3 py-1 bg-teal-900/50 hover:bg-teal-800 border border-teal-500 rounded text-teal-300 font-bold transition-colors">
                                    {showBrandInAttachment ? <EyeOff size={14} /> : <Eye size={14} />}
                                    {showBrandInAttachment ? 'ซ่อนยี่ห้อ (รวมชื่อพัสดุ)' : 'แสดงยี่ห้อ (แยกคำ)'}
                                </button>
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* ==================================================== */}
            {/* 📄 หน้าที่ 1: บันทึกข้อความขออนุมัติ */}
            {/* ==================================================== */}
            <div className="bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl relative mx-auto print:shadow-none overflow-hidden mb-8 print:mb-0" style={pageStyle}>
                {/* ตราประทับรับเรื่องงานแผนงานมุมขวาบน */}
                <div className="absolute top-[16mm] right-[20mm] w-[5.5cm] z-10 text-[13pt] leading-tight text-left">
                    {docData.isRegisteredByPlan ? (
                        <div className={`${isEditing ? 'bg-blue-50/50 p-1 -m-1 rounded transition-colors' : ''}`}>
                            <p className="font-bold">งานแผนงาน กลุ่มบริหารงบประมาณ</p>
                            <p>เลขรับที่: {renderAutoData(docData.receiveNo)}</p>
                            <p>วันที่: {renderAutoData(docData.receiveDate)}</p>
                        </div>
                    ) : (
                        <div className={`border-2 border-dashed border-gray-300 text-gray-400 p-2 text-center ${!isEditing && 'print:hidden'}`}>
                            รอเจ้าหน้าที่แผนงาน<br />ลงทะเบียนรับเรื่อง
                        </div>
                    )}
                </div>

                {/* ตราครุฑ 1.5 ซม. + บันทึกข้อความ 29pt */}
                <div className="relative flex items-end mb-2" style={{ height: '1.5cm' }}>
                    <div className="absolute left-0 bottom-0">
                        <img src="/krut.png" alt="ตราครุฑ" style={{ height: '1.5cm', width: 'auto', objectFit: 'contain' }} />
                    </div>
                    <div className="w-full text-center">
                        <h1 className="font-bold leading-none" style={{ fontSize: '29pt', marginBottom: '-4px' }}>บันทึกข้อความ</h1>
                    </div>
                </div>

                {/* ส่วนหัวสารบรรณมาตรฐาน */}
                <div className="space-y-0.5 mb-3">
                    <div>
                        <span className="font-bold text-[18pt] mr-3">ส่วนราชการ</span>
                        {isEditing ? (
                            <>
                                {renderEditable('schoolName')}
                                {'  '}
                                {renderEditable('affiliation', 'สพม....')}
                            </>
                        ) : (
                            <span>{headerSchoolLine}</span>
                        )}
                    </div>
                    <div className="flex justify-between">
                        <div>
                            <span className="font-bold text-[18pt] mr-3">ที่</span>
                            {isEditing ? renderEditable('docNo') : <span>{docData.docNo}</span>}
                        </div>
                        <div className="w-[50%]">
                            <span className="font-bold text-[18pt] mr-3">วันที่</span>
                            <span className={isEditing ? 'text-blue-700 font-bold bg-blue-50 px-1 rounded' : ''}>
                                {toThaiDate(docData.docDate, false)}
                            </span>
                        </div>
                    </div>
                    <div>
                        <span className="font-bold text-[18pt] mr-3">เรื่อง</span>
                        {renderEditable('subject')}
                    </div>
                    <div>
                        <span className="font-bold text-[18pt] mr-3">เรียน</span>
                        {renderEditable('to')}
                    </div>
                </div>

                {/* เนื้อหาบันทึกข้อความ */}
                <div className="mb-3 text-justify space-y-2">
                    <div style={{ textIndent: '2.5cm' }}>
                        ด้วยข้าพเจ้า {renderEditableSignerName('reqName', true)} ปฏิบัติหน้าที่{renderAutoData(docData.reqPosition || 'ครู')}{' '}
                        มีความประสงค์จะดำเนินงานโครงการ {renderAutoData(docData.projectName)} รหัสกิจกรรม {renderAutoData(docData.activityCode)} กิจกรรม {renderAutoData(docData.activityName)}{' '}
                        เพื่อ {renderAutoData(docData.objective)} กลุ่มเป้าหมายผู้ร่วมกิจกรรม ได้แก่ ผู้บริหาร {renderAutoData(docData.target_executives)} คน{' '}
                        ครู/บุคลากร {renderAutoData(docData.target_teachers)} คน{' '}
                        นักเรียน{docData.target_student_level ? ` (${renderAutoData(docData.target_student_level)})` : ''} {renderAutoData(docData.target_students)} คน{' '}
                        {docData.target_others ? <>และ{renderAutoData(docData.target_others)} {renderAutoData(docData.target_others_count)} คน </> : null}
                        รวม {renderAutoData(totalTargets)} คน กำหนดจัดกิจกรรมในวันที่ {renderAutoData(docData.startDate)}
                        {docData.endDate && docData.endDate !== docData.startDate ? ` ถึงวันที่ ${renderAutoData(docData.endDate)}` : ''}{' '}
                        ณ {renderAutoData(docData.location)}
                    </div>

                    <div style={{ textIndent: '2.5cm' }}>
                        {requestMode === 1 && (
                            <>
                                กิจกรรมนี้อยู่ในแผนปฏิบัติการประจำปีงบประมาณ ได้รับจัดสรรงบประมาณ {renderAutoData(docData.budgetAllocated.toLocaleString('th-TH'))} บาท คงเหลือ {renderAutoData(docData.budgetRemaining.toLocaleString('th-TH'))} บาท ครั้งนี้ขอใช้ {renderAutoData(docData.budgetRequested.toLocaleString('th-TH'))} บาท จากเงิน {renderAutoData(docData.budgetCategory)} โดยมีรายละเอียดประมาณการค่าใช้จ่าย ดังนี้
                            </>
                        )}
                        {requestMode === 2 && (
                            <>
                                กิจกรรมนี้อยู่ในแผนปฏิบัติการประจำปีงบประมาณ รหัสกิจกรรม {renderAutoData(docData.activityCode)} แต่งบประมาณที่ได้รับจัดสรรคงเหลือ จำนวน {renderAutoData(docData.budgetRemaining.toLocaleString('th-TH'))} บาท ไม่เพียงพอ จึงขออนุมัติเพิ่มวงเงิน โดยขอเปลี่ยนแปลงโอนงบประมาณจาก {renderAutoData(docData.fundingSources)} รวมเป็นจำนวนเงินที่ขอใช้ครั้งนี้ {renderAutoData(docData.budgetRequested.toLocaleString('th-TH'))} บาท จากเงิน {renderAutoData(docData.budgetCategory)} โดยมีรายละเอียดประมาณการค่าใช้จ่าย ดังนี้
                            </>
                        )}
                        {requestMode === 3 && (
                            <>
                                กิจกรรมนี้ไม่มีในแผนปฏิบัติการประจำปีงบประมาณ แต่มีความจำเป็นต้องดำเนินการ เนื่องจาก{renderEditable('mode3Reason', 'ระบุเหตุผลความจำเป็น')} จึงขออนุญาตจัดกิจกรรมใหม่ โดยขอโอนงบประมาณจาก {renderAutoData(docData.fundingSources)} จำนวนที่ขอใช้ครั้งนี้ {renderAutoData(docData.budgetRequested.toLocaleString('th-TH'))} บาท จากเงิน {renderAutoData(docData.budgetCategory)} โดยมีรายละเอียดประมาณการค่าใช้จ่าย ดังนี้
                            </>
                        )}
                    </div>

                    <div className="mt-2 mb-2" style={{ marginLeft: '2.5cm' }}>
                        {hasGeneralExpenses &&
                            docData.generalExpenses.map((exp: any, idx: number) => (
                                <div key={exp.id} className="mb-0.5">
                                    <span>{generatePreviewText(exp, idx)}</span>
                                </div>
                            ))}
                        {hasMaterials && (
                            <div className="mt-0.5">
                                <span>
                                    {hasGeneralExpenses ? `${docData.generalExpenses.length + 1}. ` : '1. '}
                                    รายการพัสดุ (วัสดุ/ครุภัณฑ์/จ้างเหมา) จำนวน {docData.materialExpenses.length} รายการ เป็นเงิน{' '}
                                    {materialSum.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท
                                </span>
                            </div>
                        )}
                        <div className="font-bold mt-1.5">
                            รวมเป็นเงินทั้งสิ้น {grandTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท ({ThaiBahtText(grandTotal)})
                        </div>
                    </div>

                    <div style={{ textIndent: '2.5cm' }}>จึงเรียนมาเพื่อโปรดพิจารณาอนุญาตให้ดำเนินกิจกรรม และอนุมัติงบประมาณ</div>
                </div>

                {/* ผู้เสนอขออนุมัติ */}
                <div className="flex justify-end mb-4 break-inside-avoid">
                    <div className="w-[48%] text-center text-[15pt] leading-tight">
                        <p className="mb-3">(ลงชื่อ)........................................................</p>
                        <div className="flex items-center justify-center flex-wrap gap-0.5">
                            <span>(</span>
                            {renderEditableSignerName('reqName')}
                            <span>)</span>
                        </div>
                        <p>{isEditing ? renderEditable('reqPosition', 'ตำแหน่ง') : (docData.reqPosition || 'ครู')}</p>
                    </div>
                </div>

                {/* สายการอนุมัติ 1-2 */}
                {(showStep1Box || !isStep2SameAsActing) && (
                    <div className={`grid gap-x-8 gap-y-4 pl-2 w-full ${showStep1Box && !isStep2SameAsActing ? 'grid-cols-2' : 'grid-cols-1 max-w-[300px]'}`}>
                        {showStep1Box && <ApprovalBox title={approvers.step1.title} comment="เห็นควรอนุญาต/อนุมัติ" signerKey={approvers.step1.signerKey} stepKey="step1" />}
                        {!isStep2SameAsActing && <ApprovalBox title={approvers.step2.title} comment="เห็นควรอนุญาต/อนุมัติ" signerKey={approvers.step2.signerKey} stepKey="step2" subTitle={approvers.step2.positionStr} />}
                    </div>
                )}
            </div>

            {/* ==================================================== */}
            {/* 📄 หน้าที่ 2: สายการอนุมัติส่วนที่เหลือ (แผนงาน + งบประมาณ + ผอ.) */}
            {/* ==================================================== */}
            <div className="bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl relative mx-auto print:shadow-none overflow-hidden mb-8 print:mb-0 print:break-before-page flex flex-col justify-start" style={pageStyle}>
                <div className="text-[15pt]">
                    <div className="text-right text-sm text-gray-500 mb-6 italic print:hidden">-- อนุมัติโครงการ (ต่อ) --</div>
                    <div className="grid grid-cols-2 gap-x-8 gap-y-6 pl-2">
                        <ApprovalBox title={approvers.step3.title} comment="ตรวจสอบแล้ว ถูกต้องตามแผน" signerKey={approvers.step3.signerKey} stepKey="step3" />
                        {showStep4Box && <ApprovalBox title={approvers.step4.title} comment="เห็นควรอนุญาต/อนุมัติ" signerKey={approvers.step4.signerKey} stepKey="step4" />}
                        {!isStep5SameAsActing && (
                            <ApprovalBox
                                title={approvers.step5.title}
                                comment={`เห็นควรอนุญาต/อนุมัติ จำนวน ${grandTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท`}
                                signerKey={approvers.step5.signerKey}
                                stepKey="step5"
                                subTitle={approvers.step5.positionStr}
                            />
                        )}

                        <div className="flex flex-col text-center text-[15pt] leading-tight mt-3 break-inside-avoid">
                            <div className="font-bold mb-1 text-left">{approvers.step6.title}</div>
                            {approvalMode === 1 ? (
                                <div className="text-gray-400 my-4 italic border-2 border-dashed border-gray-200 rounded p-2 text-sm">(รอการพิจารณาในระบบ)</div>
                            ) : (
                                <>
                                    <div className="mb-3 text-left ml-4 font-bold flex gap-4">
                                        <span>[ &nbsp; ] อนุญาต/อนุมัติ</span>
                                        <span>[ &nbsp; ] ไม่อนุมัติ</span>
                                    </div>
                                    <div className="mb-1">(ลงชื่อ)........................................................</div>
                                    <div className="flex items-center justify-center flex-wrap gap-0.5">
                                        <span>(</span>
                                        {renderEditableSignerName('step6Name')}
                                        <span>)</span>
                                    </div>
                                    {approverMode === 'ACTING' ? (
                                        <>
                                            <div>{actingPositionTitle || 'รองผู้อำนวยการโรงเรียน'} รักษาราชการแทน</div>
                                            <div>ผู้อำนวยการ{docData.schoolName}</div>
                                        </>
                                    ) : (
                                        <div>ผู้อำนวยการ{docData.schoolName}</div>
                                    )}
                                    {renderEditableDate('step6')}
                                </>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* ==================================================== */}
            {/* 📄 หน้าที่ 3: ใบแนบรายละเอียดพัสดุ */}
            {/* ==================================================== */}
            {hasMaterials && (
                <div className="bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl relative mx-auto print:shadow-none print:break-before-page p-[2cm]" style={{ fontFamily: docFontFamily }}>
                    <div className="text-[15pt]">
                        <h2 className="text-center font-bold text-[18pt] mb-1">รายละเอียดประมาณการค่าใช้จ่าย (รายการพัสดุ/จ้างเหมา)</h2>
                        <h3 className="text-center mb-5">
                            แนบท้ายบันทึกข้อความ ที่ {renderAutoData(docData.docNo)} ลงวันที่ {toThaiDate(docData.docDate, false)}
                        </h3>

                        <table className="w-full border-collapse border border-black text-center text-[13.5pt]">
                            <thead>
                                <tr>
                                    <th className="border border-black p-2 w-[8%]">ลำดับ</th>
                                    <th className="border border-black p-2">รายการพัสดุ</th>
                                    {showBrandInAttachment && <th className="border border-black p-2 w-[15%]">ยี่ห้อ</th>}
                                    <th className="border border-black p-2 w-[10%]">จำนวน</th>
                                    <th className="border border-black p-2 w-[10%]">หน่วย</th>
                                    <th className="border border-black p-2 w-[15%]">ราคาต่อหน่วย</th>
                                    <th className="border border-black p-2 w-[15%]">รวมเงิน (บาท)</th>
                                </tr>
                            </thead>
                            <tbody>
                                {docData.materialExpenses.map((exp: any, idx: number) => {
                                    let displayName = exp.item_name
                                    if (!showBrandInAttachment && exp.brand) {
                                        const brandRegex = new RegExp(`\\s*${exp.brand}\\s*`, 'gi')
                                        if (brandRegex.test(displayName)) {
                                            displayName = displayName.replace(brandRegex, ' ').trim()
                                        }
                                    }
                                    return (
                                        <tr key={exp.id}>
                                            <td className="border border-black p-2">{idx + 1}</td>
                                            <td className="border border-black p-2 text-left">{displayName}</td>
                                            {showBrandInAttachment && <td className="border border-black p-2">{exp.brand || '-'}</td>}
                                            <td className="border border-black p-2">{exp.qty}</td>
                                            <td className="border border-black p-2">{exp.unit}</td>
                                            <td className="border border-black p-2 text-right">{Number(exp.unit_price).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                            <td className="border border-black p-2 text-right">{Number(exp.total).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                        </tr>
                                    )
                                })}
                                <tr>
                                    <td colSpan={showBrandInAttachment ? 5 : 4} className="border border-black p-2 text-right font-bold">
                                        รวมค่าพัสดุทั้งสิ้น
                                    </td>
                                    <td colSpan={2} className="border border-black p-2 text-center font-bold underline decoration-double">
                                        {materialSum.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                                    </td>
                                </tr>
                            </tbody>
                        </table>

                        <div className="mt-2 text-center font-bold text-gray-700 italic">
                            ({ThaiBahtText(materialSum)})
                        </div>

                        <div className="mt-8 flex justify-between px-10 text-[14pt] text-center break-inside-avoid">
                            <div>
                                <p className="mb-8">(ลงชื่อ)........................................................ผู้เสนอโครงการ</p>
                                <div className="flex items-center justify-center flex-wrap gap-0.5">
                                    <span>(</span>
                                    {renderEditableSignerName('reqName')}
                                    <span>)</span>
                                </div>
                            </div>
                            <div>
                                <p className="mb-8">(ลงชื่อ)........................................................ผู้อนุมัติ</p>
                                <div className="flex items-center justify-center flex-wrap gap-0.5">
                                    <span>(</span>
                                    {renderEditableSignerName('step6Name')}
                                    <span>)</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            <style jsx global>{`
                .break-inside-avoid { page-break-inside: avoid; break-inside: avoid; }
                @media print {
                    @page { margin: 0; size: A4 portrait; }
                    body { background: white; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                }
            `}</style>
        </div>
    )
}