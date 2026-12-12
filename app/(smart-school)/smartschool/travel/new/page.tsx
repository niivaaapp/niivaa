'use client'

import { useState, useEffect, useMemo, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import {
    Plane, ArrowLeft, Plus, Trash2, Save, Printer, Users, Car, Building2, Wallet, Clock,
    MapPin, Camera, ExternalLink, Upload, Bus
} from 'lucide-react'
import { getTravelSetupData, saveTravelAndLoan, getNextDepartmentDocNo } from '../actions'
import {
    RankType, AccommodationMode,
    getEntitlementRates, calculateTravelDuration, calculatePerDiemNet,
    getDefaultAccomRate, calculateVehicleCompensation, calculateLoanDueDate
} from '../travel-calc'

interface TravelerItem {
    emp_code: string
    full_name: string
    position: string
    rank_type: RankType
    meal_deduct_count: number
    per_diem_amount: number
    accom_rate: number
    accom_amount: number
    transport_amount: number
    reg_fee: number
}

interface PrivateVehicleItem {
    vehicle_subtype: 'PRIVATE_CAR' | 'PRIVATE_MOTO'
    brand: string
    plate: string
    owner_emp_code: string
    owner_name: string
    reason: string
    distance_km: number
    compensation: number
}

interface GovVehicleItem {
    vehicle_id: string
    vehicle_name: string
    plate: string
    driver_name: string
    fuel_estimate: number
    fuel_pay_mode: 'CASH_LOAN' | 'BILL'
}

const PRIVATE_VEHICLE_REASONS = [
    'เป็นกรณีเร่งด่วน หากเดินทางโดยรถประจำทางจะไม่ทันเวลา',
    'โดยเส้นทางและสภาพการจราจร หากเดินทางโดยรถโดยสารยังต้องเดินทางต่อโดยรถรับจ้าง ซึ่งคาดการณ์เวลาที่แน่นอนได้ยาก เสี่ยงต่อความล่าช้าไม่ทันเวลา',
    'ต้องนำสัมภาระ วัสดุ อุปกรณ์ ไปจัดแสดง/ใช้ในการปฏิบัติราชการ',
    'มีผู้เดินทางไปราชการหลายคนใช้รถร่วมกัน เพื่อความสะดวกรวดเร็ว และประหยัดค่าใช้จ่ายของทางราชการ'
]

function TravelRequestFormContent() {
    const router = useRouter()
    const searchParams = useSearchParams()
    const editId = searchParams.get('id')
    const today = new Date().toISOString().split('T')[0]

    const [isLoading, setIsLoading] = useState(true)
    const [isSaving, setIsSaving] = useState(false)
    const [master, setMaster] = useState<any>(null)

    const [form, setForm] = useState({
        activity_id: '',
        project_id: '',
        doc_no: '',
        doc_date: today,
        ref_doc_no: '',
        ref_doc_date: today,
        ref_agency: '',
        training_title: '',
        venue: '',
        province: '',
        event_start_date: today,
        event_end_date: today,
        reg_fee_per_person: 0,
        depart_datetime: `${today}T06:00`,
        return_datetime: `${today}T18:00`,
        is_overnight: false,
        is_advance_travel: false,
        advance_travel_reason: '',
        has_leave_before_after: false,
        leave_details: '',
        vehicle_type: 'PRIVATE_CAR',
        distance_km: 0,
        accommodation_mode: 'NONE' as AccommodationMode,
        use_gov_vehicle: false,
        origin_location: '',
        route_summary: '',
        map_image_data: '',
        requester_emp_code: '',
        requester_role: '',
        origin_subdepartment_id: '',
        fund_type: 'เงินอุดหนุนรายหัว',
        is_loan_requested: false
    })

    const [privateVehicles, setPrivateVehicles] = useState<PrivateVehicleItem[]>([])
    const [govVehicles, setGovVehicles] = useState<GovVehicleItem[]>([])
    const [travelers, setTravelers] = useState<TravelerItem[]>([])

    const [loanForm, setLoanForm] = useState({
        loan_no: '',
        loan_date: today,
        due_date: '',
        borrower_emp_code: ''
    })

    const duration = useMemo(
        () => calculateTravelDuration(form.depart_datetime, form.return_datetime, form.is_overnight),
        [form.depart_datetime, form.return_datetime, form.is_overnight]
    )

    useEffect(() => {
        if (form.return_datetime) {
            setLoanForm(prev => ({ ...prev, due_date: calculateLoanDueDate(form.return_datetime) }))
        }
    }, [form.return_datetime])

    const recalcTraveler = (
        t: TravelerItem,
        perDiemDays: number,
        nights: number,
        isOvernight: boolean,
        accomMode: AccommodationMode,
        resetAccomRate = false
    ): TravelerItem => {
        const rates = getEntitlementRates(t.rank_type)
        const perDiemAmt = calculatePerDiemNet(rates.perDiem, perDiemDays, t.meal_deduct_count)
        const effectiveMode = isOvernight ? accomMode : 'NONE'
        const accomRate = resetAccomRate ? getDefaultAccomRate(t.rank_type, effectiveMode) : t.accom_rate
        const accomAmt = effectiveMode === 'NONE' ? 0 : Number((accomRate * nights).toFixed(2))
        return { ...t, per_diem_amount: perDiemAmt, accom_rate: accomRate, accom_amount: accomAmt }
    }

    useEffect(() => {
        setTravelers(prev =>
            prev.map(t => recalcTraveler(t, duration.perDiemDays, duration.nights, form.is_overnight, form.accommodation_mode, false))
        )
    }, [duration.perDiemDays, duration.nights, form.is_overnight, form.accommodation_mode])

    useEffect(() => {
        const load = async () => {
            try {
                const res = await getTravelSetupData(editId)
                if (!res.success) {
                    alert('โหลดข้อมูลไม่สำเร็จ: ' + res.error)
                    return
                }
                if (res.data) {
                    setMaster(res.data)
                    const ex = res.data.existingTravel
                    const exLoan = res.data.existingLoan
                    const schoolName = res.data.school?.name || ''

                    if (ex) {
                        setForm({
                            activity_id: ex.activity_id || '',
                            project_id: ex.project_id || '',
                            doc_no: ex.doc_no || '',
                            doc_date: ex.doc_date || today,
                            ref_doc_no: ex.ref_doc_no || '',
                            ref_doc_date: ex.ref_doc_date || today,
                            ref_agency: ex.ref_agency || '',
                            training_title: ex.training_title || '',
                            venue: ex.venue || '',
                            province: ex.province || '',
                            event_start_date: ex.event_start_date || today,
                            event_end_date: ex.event_end_date || today,
                            reg_fee_per_person: Number(ex.reg_fee_per_person) || 0,
                            depart_datetime: ex.depart_datetime ? String(ex.depart_datetime).slice(0, 16) : `${today}T06:00`,
                            return_datetime: ex.return_datetime ? String(ex.return_datetime).slice(0, 16) : `${today}T18:00`,
                            is_overnight: Boolean(ex.is_overnight),
                            is_advance_travel: Boolean(ex.is_advance_travel),
                            advance_travel_reason: ex.advance_travel_reason || '',
                            has_leave_before_after: Boolean(ex.has_leave_before_after),
                            leave_details: ex.leave_details || '',
                            vehicle_type: ex.vehicle_type || 'PRIVATE_CAR',
                            distance_km: Number(ex.distance_km) || 0,
                            accommodation_mode: (ex.accommodation_mode || 'NONE') as AccommodationMode,
                            use_gov_vehicle: Boolean(ex.use_gov_vehicle),
                            origin_location: ex.origin_location || schoolName,
                            route_summary: ex.route_summary || '',
                            map_image_data: ex.map_image_data || '',
                            requester_emp_code: ex.requester_emp_code || '',
                            requester_role: ex.requester_role || '',
                            origin_subdepartment_id: ex.origin_subdepartment_id || '',
                            fund_type: ex.fund_type || res.data.fundTypes?.[0] || 'เงินอุดหนุนรายหัว',
                            is_loan_requested: Boolean(ex.is_loan_requested)
                        })
                        if (Array.isArray(ex.travelers)) setTravelers(ex.travelers)
                        if (Array.isArray(ex.private_vehicles)) setPrivateVehicles(ex.private_vehicles)
                        if (Array.isArray(ex.gov_vehicles)) setGovVehicles(ex.gov_vehicles)
                        if (exLoan) {
                            setLoanForm({
                                loan_no: exLoan.loan_no || res.data.autoLoanInfo?.loan_no || '',
                                loan_date: exLoan.loan_date || today,
                                due_date: exLoan.due_date || '',
                                borrower_emp_code: exLoan.borrower_emp_code || ex.requester_emp_code || ''
                            })
                        } else {
                            setLoanForm(prev => ({ ...prev, loan_no: res.data.autoLoanInfo?.loan_no || '' }))
                        }
                    } else {
                        setForm(prev => ({
                            ...prev,
                            origin_location: schoolName,
                            fund_type: res.data.fundTypes?.[0] || 'เงินอุดหนุนรายหัว'
                        }))
                        setLoanForm(prev => ({ ...prev, loan_no: res.data.autoLoanInfo?.loan_no || '' }))
                    }
                }
            } catch (err: any) {
                alert('เกิดข้อผิดพลาดในการโหลดข้อมูล: ' + (err?.message || err))
            } finally {
                setIsLoading(false)
            }
        }
        load()
    }, [editId])

    const allEmployees = master?.employees || []
    const getEmpLabel = (e: any) => `${e.prefix || ''}${e.first_name || ''} ${e.last_name || ''}`.trim()

    // บีบอัดภาพแผนที่ฝั่ง Client ให้ขนาดไม่ใหญ่เกินไป (max 900px, JPEG 0.72)
    const compressImageBlob = (blob: Blob) => {
        const img = new Image()
        const url = URL.createObjectURL(blob)
        img.onload = () => {
            const maxW = 900
            const scale = img.width > maxW ? maxW / img.width : 1
            const canvas = document.createElement('canvas')
            canvas.width = Math.round(img.width * scale)
            canvas.height = Math.round(img.height * scale)
            const ctx = canvas.getContext('2d')
            if (ctx) {
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
                const dataUrl = canvas.toDataURL('image/jpeg', 0.72)
                setForm(p => ({ ...p, map_image_data: dataUrl }))
            }
            URL.revokeObjectURL(url)
        }
        img.src = url
    }

    // 1) ปุ่มเปิด Google Maps แสดงเส้นทาง
    const openGoogleMaps = () => {
        const origin = encodeURIComponent(form.origin_location || master?.school?.name || '')
        const dest = encodeURIComponent(`${form.venue} ${form.province}`.trim())
        window.open(`https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${dest}&travelmode=driving`, '_blank')
    }

    // 2) ปุ่มจับภาพจากแท็บแผนที่ (Screen Capture API)
    const captureMapTab = async () => {
        try {
            const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false })
            const video = document.createElement('video')
            video.srcObject = stream
            await video.play()
            await new Promise(r => setTimeout(r, 250))

            const maxW = 900
            const scale = video.videoWidth > maxW ? maxW / video.videoWidth : 1
            const canvas = document.createElement('canvas')
            canvas.width = Math.round(video.videoWidth * scale)
            canvas.height = Math.round(video.videoHeight * scale)
            const ctx = canvas.getContext('2d')
            if (ctx) {
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
                setForm(p => ({ ...p, map_image_data: canvas.toDataURL('image/jpeg', 0.72) }))
            }
            stream.getTracks().forEach(t => t.stop())
        } catch (err: any) {
            if (err?.name !== 'NotAllowedError') {
                alert('ไม่สามารถจับภาพหน้าจอได้ (รองรับบน Chrome/Edge บน PC) หรือใช้การกด Ctrl+V วางภาพแทนได้ครับ')
            }
        }
    }

    // 3) รองรับ Ctrl+V วางภาพแผนที่
    const handlePasteMap = (e: React.ClipboardEvent) => {
        const items = e.clipboardData?.items || []
        for (let i = 0; i < items.length; i++) {
            if (items[i].type.startsWith('image/')) {
                const file = items[i].getAsFile()
                if (file) compressImageBlob(file)
                e.preventDefault()
                break
            }
        }
    }

    const handleActivityChange = (actId: string) => {
        const act = (master?.activities || []).find((a: any) => a.id === actId)
        setForm(prev => ({
            ...prev,
            activity_id: actId,
            project_id: act?.project_id || '',
            fund_type: (act?.fund_type && !act.fund_type.includes('เงินปัจจัยพื้นฐาน')) ? act.fund_type : prev.fund_type
        }))
    }

    const applyRegFeeToAll = (fee: number) => {
        setForm(p => ({ ...p, reg_fee_per_person: fee }))
        setTravelers(prev => prev.map(t => ({ ...t, reg_fee: fee })))
    }

    const addTraveler = () => {
        const defaultAccom = getDefaultAccomRate('A', form.is_overnight ? form.accommodation_mode : 'NONE')
        const base: TravelerItem = {
            emp_code: '',
            full_name: '',
            position: 'ครู',
            rank_type: 'A',
            meal_deduct_count: 0,
            per_diem_amount: 0,
            accom_rate: defaultAccom,
            accom_amount: 0,
            transport_amount: 0,
            reg_fee: form.reg_fee_per_person || 0
        }
        setTravelers(prev => [...prev, recalcTraveler(base, duration.perDiemDays, duration.nights, form.is_overnight, form.accommodation_mode, true)])
    }
    const importAllEmployees = () => {
        if (allEmployees.length === 0) return alert('ไม่พบรายชื่อบุคลากรในระบบ')
        if (!confirm(`ต้องการนำเข้ารายชื่อครูและบุคลากรทั้งหมดจำนวน ${allEmployees.length} คน ใช่หรือไม่?`)) return

        const existingCodes = new Set(travelers.map(t => t.emp_code))
        const newItems: TravelerItem[] = allEmployees
            .filter((emp: any) => !existingCodes.has(emp.emp_code))
            .map((emp: any) => {
                const standing = (emp.academic_standing || '').trim()
                const pos = emp.position_title || standing || 'ครู'
                const rankType: RankType = (standing.includes('เชี่ยวชาญ') || pos.includes('เชี่ยวชาญ')) ? 'B' : 'A'
                const base: TravelerItem = {
                    emp_code: emp.emp_code,
                    full_name: getEmpLabel(emp),
                    position: standing ? `${pos} (${standing})` : pos,
                    rank_type: rankType,
                    meal_deduct_count: 0,
                    per_diem_amount: 0,
                    accom_rate: getDefaultAccomRate(rankType, form.is_overnight ? form.accommodation_mode : 'NONE'),
                    accom_amount: 0,
                    transport_amount: 0,
                    reg_fee: form.reg_fee_per_person || 0
                }
                return recalcTraveler(base, duration.perDiemDays, duration.nights, form.is_overnight, form.accommodation_mode, true)
            })

        setTravelers(prev => [...prev, ...newItems])
    }
    const updateTraveler = (idx: number, patch: Partial<TravelerItem>, resetAccom = false) => {
        setTravelers(prev => prev.map((t, i) => {
            if (i !== idx) return t
            return recalcTraveler({ ...t, ...patch }, duration.perDiemDays, duration.nights, form.is_overnight, form.accommodation_mode, resetAccom)
        }))
    }

    // ตรวจ academic_standing (partial match "เชี่ยวชาญ") -> 270 บาท/วัน อัตโนมัติ
    const selectTravelerEmp = (idx: number, empCode: string) => {
        const emp = allEmployees.find((e: any) => e.emp_code === empCode)
        const standing = (emp?.academic_standing || '').trim()
        const pos = emp?.position_title || standing || 'ครู'
        const isExpert = standing.includes('เชี่ยวชาญ') || pos.includes('เชี่ยวชาญ')
        updateTraveler(idx, {
            emp_code: empCode,
            full_name: emp ? getEmpLabel(emp) : '',
            position: standing ? `${pos} (${standing})` : pos,
            rank_type: isExpert ? 'B' : 'A'
        }, true)
        if (idx === 0 && !form.requester_emp_code) {
            setForm(p => ({ ...p, requester_emp_code: empCode }))
            setLoanForm(p => ({ ...p, borrower_emp_code: empCode }))
        }
    }

    // จัดการพาหนะส่วนตัว (หลายคัน) + ซิงก์เงินชดเชยให้ผู้ครอบครองรถอัตโนมัติ
    const syncPrivateCompToTravelers = (nextVehicles: PrivateVehicleItem[]) => {
        const compByOwner: Record<string, number> = {}
        nextVehicles.forEach(v => {
            if (v.owner_emp_code) {
                compByOwner[v.owner_emp_code] = (compByOwner[v.owner_emp_code] || 0) + Number(v.compensation || 0)
            }
        })
        setTravelers(prev => prev.map(t => (
            t.emp_code && compByOwner[t.emp_code] !== undefined
                ? { ...t, transport_amount: compByOwner[t.emp_code] }
                : t
        )))
    }

    const addPrivateVehicle = () => {
        const km = form.distance_km || 0
        const comp = calculateVehicleCompensation('PRIVATE_CAR', km)
        const next: PrivateVehicleItem[] = [
            ...privateVehicles,
            {
                vehicle_subtype: 'PRIVATE_CAR',
                brand: '',
                plate: '',
                owner_emp_code: '',
                owner_name: '',
                reason: PRIVATE_VEHICLE_REASONS[0],
                distance_km: km,
                compensation: comp
            }
        ]
        setPrivateVehicles(next)
    }

    const updatePrivateVehicle = (idx: number, patch: Partial<PrivateVehicleItem>) => {
        const next = privateVehicles.map((v, i) => {
            if (i !== idx) return v
            const merged = { ...v, ...patch }
            if (patch.owner_emp_code !== undefined) {
                const owner = travelers.find(t => t.emp_code === patch.owner_emp_code) || allEmployees.find((e: any) => e.emp_code === patch.owner_emp_code)
                merged.owner_name = owner ? (owner.full_name || getEmpLabel(owner)) : ''
            }
            merged.compensation = calculateVehicleCompensation(merged.vehicle_subtype, merged.distance_km)
            return merged
        })
        setPrivateVehicles(next)
        syncPrivateCompToTravelers(next)
    }

    // จัดการรถยนต์ส่วนกลาง (รถราชการ)
    const addGovVehicle = () => {
        const fuelEst = calculateVehicleCompensation('PRIVATE_CAR', form.distance_km || 0)
        setGovVehicles(prev => [
            ...prev,
            {
                vehicle_id: '',
                vehicle_name: '',
                plate: '',
                driver_name: '',
                fuel_estimate: fuelEst,
                fuel_pay_mode: 'CASH_LOAN'
            }
        ])
    }

    const updateGovVehicle = (idx: number, patch: Partial<GovVehicleItem>) => {
        setGovVehicles(prev => prev.map((g, i) => {
            if (i !== idx) return g
            const merged = { ...g, ...patch }
            if (patch.vehicle_id) {
                const found = (master?.vehicles || []).find((v: any) => v.id === patch.vehicle_id)
                if (found) {
                    merged.vehicle_name = found.vehicle_name
                    merged.plate = found.license_plate
                }
            }
            return merged
        }))
    }

    const totals = useMemo(() => {
        const perDiem = travelers.reduce((s, t) => s + Number(t.per_diem_amount || 0), 0)
        const accom = form.is_overnight ? travelers.reduce((s, t) => s + Number(t.accom_amount || 0), 0) : 0
        const transport = travelers.reduce((s, t) => s + Number(t.transport_amount || 0), 0)
        const regFee = travelers.reduce((s, t) => s + Number(t.reg_fee || 0), 0)
        const govFuelCash = form.use_gov_vehicle
            ? govVehicles.filter(g => g.fuel_pay_mode === 'CASH_LOAN').reduce((s, g) => s + Number(g.fuel_estimate || 0), 0)
            : 0
        const govFuelTotal = form.use_gov_vehicle
            ? govVehicles.reduce((s, g) => s + Number(g.fuel_estimate || 0), 0)
            : 0
        return {
            perDiem: Number(perDiem.toFixed(2)),
            accom: Number(accom.toFixed(2)),
            transport: Number(transport.toFixed(2)),
            regFee: Number(regFee.toFixed(2)),
            govFuelCash: Number(govFuelCash.toFixed(2)),
            govFuelTotal: Number(govFuelTotal.toFixed(2)),
            grand: Number((perDiem + accom + transport + regFee + govFuelTotal).toFixed(2)),
            loanable: Number((perDiem + accom + transport + regFee + govFuelCash).toFixed(2))
        }
    }, [travelers, form.is_overnight, form.use_gov_vehicle, govVehicles])

    const handleSave = async () => {
        if (!form.training_title.trim()) return alert('กรุณาระบุชื่อโครงการประชุม / อบรม / ราชการที่ไปปฏิบัติ')
        if (travelers.length === 0) return alert('กรุณาเพิ่มรายชื่อผู้เดินทางอย่างน้อย 1 คน')

        const borrowerEmp = allEmployees.find((e: any) => e.emp_code === (loanForm.borrower_emp_code || form.requester_emp_code))
        const borrowerName = borrowerEmp ? getEmpLabel(borrowerEmp) : (travelers[0]?.full_name || '')
        const borrowerPos = borrowerEmp?.position_title || travelers[0]?.position || 'ครู'

        setIsSaving(true)
        try {
            const res = await saveTravelAndLoan({
                id: editId,
                schoolId: master.school.id,
                travel: {
                    ...form,
                    project_id: form.project_id || null,
                    activity_id: form.activity_id || null,
                    vehicle_type: privateVehicles.length > 0 ? privateVehicles[0].vehicle_subtype : (form.use_gov_vehicle ? 'GOV_CAR' : form.vehicle_type),
                    total_hours: duration.totalHours,
                    per_diem_days: duration.perDiemDays,
                    nights: duration.nights,
                    private_vehicles: privateVehicles,
                    gov_vehicles: form.use_gov_vehicle ? govVehicles : [],
                    travelers,
                    total_per_diem: totals.perDiem,
                    total_accom: totals.accom,
                    total_transport: totals.transport + totals.govFuelTotal,
                    total_reg_fee: totals.regFee,
                    grand_total: totals.grand
                },
                loan: {
                    enabled: form.is_loan_requested,
                    loan_no: loanForm.loan_no || master.autoLoanInfo?.loan_no || '',
                    loan_date: loanForm.loan_date,
                    due_date: loanForm.due_date,
                    borrower_emp_code: loanForm.borrower_emp_code || form.requester_emp_code,
                    borrower_name: borrowerName,
                    borrower_position: borrowerPos,
                    loan_amount: totals.loanable,
                    autoLoanInfo: master.autoLoanInfo
                }
            })
            if (!res.success) return alert('บันทึกไม่สำเร็จ: ' + res.error)
            router.push(`/smartschool/travel/${res.id}/preview`)
        } finally {
            setIsSaving(false)
        }
    }
    // รายการงานย่อยไม่ซ้ำจากตาราง departments
    const uniqueSubDepts = useMemo(() => {
        const map = new Map<string, any>()
            ; (master?.departments || []).forEach((d: any) => {
                if (d.subdepartment_id && !map.has(d.subdepartment_id)) map.set(d.subdepartment_id, d)
            })
        return Array.from(map.values())
    }, [master?.departments])

    const handleSubDeptChange = async (subId: string) => {
        setForm(p => ({ ...p, origin_subdepartment_id: subId }))
        if (subId && master?.school?.id && !editId) {
            const res = await getNextDepartmentDocNo(master.school.id, subId, form.doc_date)
            if (res.success && 'data' in res && res.data?.full_doc_no) {
                const fullDocNo = res.data.full_doc_no
                setForm(p => ({ ...p, doc_no: fullDocNo }))
            }
        }
    }

    const handleRequesterChange = async (empCode: string) => {
        const emp = allEmployees.find((e: any) => e.emp_code === empCode)
        const role = emp?.role_name || ''
        const subId = emp?.subdepartment_id ? String(emp.subdepartment_id) : ''
        setForm(p => ({ ...p, requester_emp_code: empCode, requester_role: role }))
        if (subId && !form.origin_subdepartment_id) {
            await handleSubDeptChange(subId)
        }
    }

    if (isLoading) return <div className="min-h-screen bg-[#0B1528] text-teal-400 flex justify-center items-center font-bold">กำลังโหลดข้อมูลคำขอไปราชการ...</div>

    const fundTypeOptions: string[] = master?.fundTypes?.length > 0 ? master.fundTypes : ['เงินอุดหนุนรายหัว', 'เงินรายได้สถานศึกษา']

    return (
        <div className="min-h-screen bg-[#0B1528] text-white p-4 md:p-6 font-sans pb-24">
            <Link href="/smartschool" className="text-xs text-teal-300 hover:underline flex items-center gap-1 mb-1">
                <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้าหลัก SmartSchool
            </Link>
            <header className="max-w-6xl mx-auto mb-6 bg-[#002B49] p-4 rounded-xl shadow-lg border-b-4 border-teal-500 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h1 className="text-lg font-bold text-white flex items-center gap-2">
                        <Plane className="w-5 h-5 text-teal-400" /> ขออนุมัติเดินทางไปราชการ &amp; สัญญาการยืมเงิน
                    </h1>
                    <p className="text-xs text-teal-300 mt-0.5">
                        คำนวณสิทธิ์ พ.ร.ฎ. อัตโนมัติ + พาหนะส่วนตัว/ส่วนกลาง + แผนที่รับรองระยะทาง
                    </p>
                    <div className="mt-2">
                        <Link href="/smartschool" className="inline-flex items-center gap-1 px-3 py-1 bg-gray-800 hover:bg-gray-700 rounded-lg text-xs border border-gray-600">
                            <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้าหลัก
                        </Link>
                    </div>
                </div>
                <div className="self-end md:self-center bg-white/10 border border-white/20 rounded-xl px-3 py-2 shrink-0">
                    <img src="/niivaa_SmartSchool.png" alt="NiiVaa SmartSchool" className="h-10 w-auto object-contain" />
                </div>
            </header>

            <main className="max-w-6xl mx-auto space-y-6">
                {/* 1. ข้อมูลราชการที่ปฏิบัติ */}
                <section className="bg-[#002B49] border border-[#008080]/50 rounded-xl p-5 shadow-xl space-y-4">
                    <h2 className="text-sm font-bold text-[#98FB98] border-b border-gray-700 pb-2">
                        1. หลักฐานหนังสือ/คำสั่งต้นเรื่อง &amp; รายละเอียดการไปราชการ
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                        {/* แถวบนสุด: ผู้เสนอเรื่อง + ปฏิบัติหน้าที่ + งานย่อยต้นเรื่อง */}
                        <div>
                            <label className="text-teal-300 block mb-1">ผู้เสนอเรื่องขออนุมัติ</label>
                            <select value={form.requester_emp_code} onChange={e => handleRequesterChange(e.target.value)} className="w-full bg-[#0B1528] border border-teal-500/60 rounded px-2.5 py-2 text-white">
                                <option value="">-- เลือกผู้เสนอเรื่อง --</option>
                                {allEmployees.map((e: any) => <option key={e.emp_code} value={e.emp_code}>{getEmpLabel(e)}</option>)}
                            </select>
                        </div>
                        <div>
                            <label className="text-teal-300 block mb-1">ปฏิบัติหน้าที่ (แก้ไขได้)</label>
                            <input type="text" value={form.requester_role} onChange={e => setForm(p => ({ ...p, requester_role: e.target.value }))} placeholder="เช่น หัวหน้ากลุ่มสาระฯ / ครูที่ปรึกษา" className="w-full bg-[#0B1528] border border-teal-500/60 rounded px-2.5 py-2 text-white" />
                        </div>
                        <div className="md:col-span-2">
                            <label className="text-amber-300 block mb-1">งานย่อยต้นเรื่อง (ออกเลขที่บันทึกข้อความอัตโนมัติ)</label>
                            <select value={form.origin_subdepartment_id} onChange={e => handleSubDeptChange(e.target.value)} className="w-full bg-[#0B1528] border border-amber-500/60 rounded px-2.5 py-2 text-amber-200">
                                <option value="">-- เลือกงานย่อยต้นเรื่อง --</option>
                                {uniqueSubDepts.map((d: any) => (
                                    <option key={d.subdepartment_id} value={d.subdepartment_id}>
                                        {d.subdepartment_name} ({d.department_name})
                                    </option>
                                ))}
                            </select>
                        </div>

                        {/* ที่บันทึกข้อความ / วันที่ / กิจกรรม */}
                        <div>
                            <label className="text-gray-300 block mb-1">ที่บันทึกข้อความขออนุมัติ</label>
                            <input type="text" value={form.doc_no} onChange={e => setForm(p => ({ ...p, doc_no: e.target.value }))} placeholder="เช่น บห. 015/2570" className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-2 text-white" />
                        </div>
                        <div>
                            <label className="text-gray-300 block mb-1">วันที่บันทึกข้อความ</label>
                            <input type="date" value={form.doc_date} onChange={e => setForm(p => ({ ...p, doc_date: e.target.value }))} className="w-full bg-[#E8F8F5] text-[#002B49] font-bold rounded px-2.5 py-1.5" />
                        </div>
                        <div className="md:col-span-2">
                            <label className="text-gray-300 block mb-1">เชื่อมโยงกิจกรรมจากแผนปฏิบัติการ</label>
                            <select value={form.activity_id} onChange={e => handleActivityChange(e.target.value)} className="w-full bg-[#0B1528] border border-teal-500/60 rounded px-2.5 py-2 text-white">
                                <option value="">-- เลือกกิจกรรมจากแผนปฏิบัติการ --</option>
                                {(master?.activities || []).map((a: any) => (
                                    <option key={a.id} value={a.id}>[{a.activity_code}] {a.activity_name}</option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="text-gray-300 block mb-1">หนังสือ/คำสั่งต้นเรื่อง ที่</label>
                            <input type="text" value={form.ref_doc_no} onChange={e => setForm(p => ({ ...p, ref_doc_no: e.target.value }))} placeholder="เช่น ศธ 04291/1234" className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-2 text-white" />
                        </div>
                        <div>
                            <label className="text-gray-300 block mb-1">ลงวันที่ (หนังสือต้นเรื่อง)</label>
                            <input type="date" value={form.ref_doc_date} onChange={e => setForm(p => ({ ...p, ref_doc_date: e.target.value }))} className="w-full bg-[#E8F8F5] text-[#002B49] font-bold rounded px-2.5 py-1.5" />
                        </div>
                        <div className="md:col-span-2">
                            <label className="text-gray-300 block mb-1">หน่วยงานที่จัด / เจ้าของหนังสือหรือคำสั่ง</label>
                            <input type="text" value={form.ref_agency} onChange={e => setForm(p => ({ ...p, ref_agency: e.target.value }))} placeholder="เช่น สพม.สุรินทร์ / คำสั่งโรงเรียน..." className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-2 text-white" />
                        </div>

                        <div className="md:col-span-2">
                            <label className="text-gray-300 block mb-1">ชื่อโครงการประชุม / อบรม / ราชการที่ไปปฏิบัติ *</label>
                            <input type="text" value={form.training_title} onChange={e => setForm(p => ({ ...p, training_title: e.target.value }))} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-2 text-white font-bold" />
                        </div>
                        <div>
                            <label className="text-gray-300 block mb-1">วันที่จัดงาน (เริ่มต้น)</label>
                            <input type="date" value={form.event_start_date} onChange={e => setForm(p => ({ ...p, event_start_date: e.target.value }))} className="w-full bg-[#E8F8F5] text-[#002B49] font-bold rounded px-2.5 py-1.5" />
                        </div>
                        <div>
                            <label className="text-gray-300 block mb-1">วันที่จัดงาน (สิ้นสุด)</label>
                            <input type="date" value={form.event_end_date} onChange={e => setForm(p => ({ ...p, event_end_date: e.target.value }))} className="w-full bg-[#E8F8F5] text-[#002B49] font-bold rounded px-2.5 py-1.5" />
                        </div>

                        <div className="md:col-span-2">
                            <label className="text-gray-300 block mb-1">สถานที่จัดประชุม/อบรม (ห้อง / อาคาร / หน่วยงาน / โรงแรม / อำเภอ)</label>
                            <input type="text" value={form.venue} onChange={e => setForm(p => ({ ...p, venue: e.target.value }))} placeholder="เช่น ห้องประชุมเพชรชมพู โรงแรมทองธารินทร์ อ.เมืองสุรินทร์" className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-2 text-white" />
                        </div>
                        <div>
                            <label className="text-gray-300 block mb-1">จังหวัด</label>
                            <input type="text" value={form.province} onChange={e => setForm(p => ({ ...p, province: e.target.value }))} placeholder="เช่น สุรินทร์" className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-2 text-white" />
                        </div>
                        <div>
                            <label className="text-amber-300 block mb-1">ค่าลงทะเบียน (อัตราคนละ ... บาท)</label>
                            <input type="number" min={0} value={form.reg_fee_per_person} onChange={e => applyRegFeeToAll(Math.max(0, Number(e.target.value)))} className="w-full bg-[#0B1528] border border-amber-500/60 rounded px-2.5 py-2 text-amber-200 font-mono font-bold" />
                        </div>
                    </div>
                </section>

                {/* 2. วัน-เวลาเดินทาง การลา แผนที่ และพาหนะ */}
                <section className="bg-[#002B49] border border-teal-500/50 rounded-xl p-5 shadow-xl space-y-4">
                    <h2 className="text-sm font-bold text-[#98FB98] border-b border-gray-700 pb-2 flex items-center gap-2">
                        <Clock className="w-4 h-4" /> 2. วัน-เวลาเดินทาง การขอลา แผนที่รับรองระยะทาง และพาหนะ
                    </h2>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs items-end">
                        <div>
                            <label className="text-gray-300 block mb-1">วัน-เวลา ออกจากที่พัก/สำนักงาน</label>
                            <input type="datetime-local" value={form.depart_datetime} onChange={e => setForm(p => ({ ...p, depart_datetime: e.target.value }))} className="w-full bg-[#E8F8F5] text-[#002B49] font-bold rounded px-2.5 py-1.5" />
                        </div>
                        <div>
                            <label className="text-gray-300 block mb-1">วัน-เวลา กลับถึงที่พัก/สำนักงาน</label>
                            <input type="datetime-local" value={form.return_datetime} onChange={e => setForm(p => ({ ...p, return_datetime: e.target.value }))} className="w-full bg-[#E8F8F5] text-[#002B49] font-bold rounded px-2.5 py-1.5" />
                        </div>
                        <label className="flex items-center gap-2 bg-[#0B1528] border border-teal-500/50 rounded px-3 py-2 cursor-pointer font-bold text-amber-300">
                            <input type="checkbox" checked={form.is_overnight} onChange={e => setForm(p => ({ ...p, is_overnight: e.target.checked, accommodation_mode: e.target.checked ? (p.accommodation_mode === 'NONE' ? 'LUMP_SUM' : p.accommodation_mode) : 'NONE' }))} className="w-4 h-4 accent-amber-500" />
                            <span>มีการพักค้างคืน (พักแรม)</span>
                        </label>
                    </div>

                    {/* เงื่อนไขเพิ่มเติม: เดินทางล่วงหน้า & การลา */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        <div className="bg-[#0B1528] p-3 rounded-lg border border-gray-700 space-y-2">
                            <label className="flex items-center gap-2 cursor-pointer font-bold text-teal-300">
                                <input type="checkbox" checked={form.is_advance_travel} onChange={e => setForm(p => ({ ...p, is_advance_travel: e.target.checked }))} className="w-4 h-4 accent-teal-500" />
                                <span>ขออนุมัติเดินทางล่วงหน้า (ก่อนวันจัดงาน)</span>
                            </label>
                            {form.is_advance_travel && (
                                <input type="text" value={form.advance_travel_reason} onChange={e => setForm(p => ({ ...p, advance_travel_reason: e.target.value }))} placeholder="ระบุเหตุผลความจำเป็น เช่น ระยะทางไกล ต้องลงทะเบียนเวลา 08.00 น." className="w-full bg-[#002B49] border border-teal-500/50 rounded px-2.5 py-1.5 text-white" />
                            )}
                        </div>
                        <div className="bg-[#0B1528] p-3 rounded-lg border border-gray-700 space-y-2">
                            <label className="flex items-center gap-2 cursor-pointer font-bold text-amber-300">
                                <input type="checkbox" checked={form.has_leave_before_after} onChange={e => setForm(p => ({ ...p, has_leave_before_after: e.target.checked }))} className="w-4 h-4 accent-amber-500" />
                                <span>มีการขอลา (ก่อนวัน หรือหลังวันปฏิบัติราชการ)</span>
                            </label>
                            {form.has_leave_before_after && (
                                <input type="text" value={form.leave_details} onChange={e => setForm(p => ({ ...p, leave_details: e.target.value }))} placeholder="ระบุวันลา เช่น ลากิจวันที่ ... (งดนับเวลาระหว่างลาในการเบิกเบี้ยเลี้ยง)" className="w-full bg-[#002B49] border border-amber-500/50 rounded px-2.5 py-1.5 text-white" />
                            )}
                        </div>
                    </div>

                    {/* สรุปสิทธิ์ตาม พ.ร.ฎ. และรูปแบบค่าเช่าที่พัก */}
                    <div className="bg-[#0B1528] border border-teal-500/40 rounded-lg p-3 grid grid-cols-2 md:grid-cols-5 gap-3 text-xs items-center text-center">
                        <div>
                            <div className="text-gray-400">ระยะเวลารวม</div>
                            <div className="text-base font-bold text-white font-mono">{duration.fullDays} วัน {duration.remHours} ชม.</div>
                        </div>
                        <div>
                            <div className="text-gray-400">รวมเป็นชั่วโมง</div>
                            <div className="text-base font-bold text-teal-300 font-mono">{duration.totalHours} ชม.</div>
                        </div>
                        <div>
                            <div className="text-gray-400">สิทธิ์เบี้ยเลี้ยง (ม.16)</div>
                            <div className="text-base font-bold text-[#98FB98] font-mono">{duration.perDiemDays} วัน</div>
                        </div>
                        <div>
                            <div className="text-gray-400">จำนวนคืนที่พัก</div>
                            <div className="text-base font-bold text-amber-300 font-mono">{duration.nights} คืน</div>
                        </div>
                        <div className="text-left">
                            <label className="text-gray-400 flex items-center gap-1 mb-1"><Building2 className="w-3 h-3" /> รูปแบบค่าเช่าที่พัก</label>
                            <select disabled={!form.is_overnight} value={form.is_overnight ? form.accommodation_mode : 'NONE'} onChange={e => setForm(p => ({ ...p, accommodation_mode: e.target.value as AccommodationMode }))} className="w-full bg-[#002B49] border border-amber-500/60 rounded px-2 py-1.5 text-amber-200 font-bold disabled:opacity-40">
                                <option value="NONE">ไม่เบิกค่าเช่าที่พัก</option>
                                <option value="LUMP_SUM">เหมาจ่าย (800 / 1,200)</option>
                                <option value="ACTUAL_SINGLE">จ่ายจริง พักเดี่ยว</option>
                                <option value="ACTUAL_DOUBLE">จ่ายจริง พักคู่</option>
                            </select>
                        </div>
                    </div>

                    {/* แผนที่แสดงเส้นทาง & รับรองระยะทาง (Zero-Cost) */}
                    <div className="bg-[#0B1528] p-4 rounded-lg border border-teal-500/40 space-y-3 text-xs" onPaste={handlePasteMap}>
                        <div className="flex flex-wrap justify-between items-center gap-2">
                            <span className="font-bold text-teal-300 flex items-center gap-1.5"><MapPin className="w-4 h-4" /> แผนที่เส้นทาง &amp; รับรองระยะทาง (Zero-Cost)</span>
                            <div className="flex flex-wrap gap-2">
                                <button type="button" onClick={openGoogleMaps} className="px-3 py-1.5 bg-blue-700 hover:bg-blue-600 rounded font-bold flex items-center gap-1">
                                    <ExternalLink className="w-3.5 h-3.5" /> 1. เปิด Google Maps
                                </button>
                                <button type="button" onClick={captureMapTab} className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-600 rounded font-bold flex items-center gap-1">
                                    <Camera className="w-3.5 h-3.5" /> 2. จับภาพจากแท็บแผนที่
                                </button>
                                <label className="px-3 py-1.5 bg-gray-700 hover:bg-gray-600 rounded font-bold flex items-center gap-1 cursor-pointer">
                                    <Upload className="w-3.5 h-3.5" /> อัปโหลดภาพ
                                    <input type="file" accept="image/*" className="hidden" onChange={e => e.target.files?.[0] && compressImageBlob(e.target.files[0])} />
                                </label>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            <div>
                                <label className="text-gray-300 block mb-1">สถานที่ออกเดินทาง (ต้นทาง)</label>
                                <input type="text" value={form.origin_location} onChange={e => setForm(p => ({ ...p, origin_location: e.target.value }))} className="w-full bg-[#002B49] border border-gray-600 rounded px-2.5 py-1.5 text-white" />
                            </div>
                            <div>
                                <label className="text-gray-300 block mb-1">ระยะทางไป-กลับรวม (กม.)</label>
                                <input type="number" min={0} value={form.distance_km} onChange={e => setForm(p => ({ ...p, distance_km: Math.max(0, Number(e.target.value)) }))} className="w-full bg-[#002B49] border border-teal-500/60 rounded px-2.5 py-1.5 text-[#98FB98] font-mono font-bold" />
                            </div>
                            <div>
                                <label className="text-gray-300 block mb-1">เส้นทางโดยสังเขป (แสดงใต้ภาพแผนที่)</label>
                                <input type="text" value={form.route_summary} onChange={e => setForm(p => ({ ...p, route_summary: e.target.value }))} placeholder="เช่น ใช้ทางหลวงหมายเลข 214 ผ่าน อ.ท่าตูม..." className="w-full bg-[#002B49] border border-gray-600 rounded px-2.5 py-1.5 text-white" />
                            </div>
                        </div>

                        {form.map_image_data ? (
                            <div className="relative inline-block border border-teal-500/50 rounded-lg overflow-hidden bg-black/40 p-1">
                                <img src={form.map_image_data} alt="แผนที่เส้นทาง" className="max-h-48 w-auto object-contain rounded" />
                                <button type="button" onClick={() => setForm(p => ({ ...p, map_image_data: '' }))} className="absolute top-2 right-2 px-2 py-1 bg-red-600 hover:bg-red-500 rounded text-[11px] font-bold">ลบภาพ</button>
                            </div>
                        ) : (
                            <div className="border border-dashed border-gray-600 rounded-lg p-3 text-center text-gray-400">
                                คลิกในกรอบนี้แล้วกด <strong className="text-white">Ctrl + V</strong> เพื่อวางภาพแผนที่ที่แคปไว้ หรือกดปุ่ม <strong>จับภาพจากแท็บแผนที่</strong> ด้านบน
                            </div>
                        )}
                    </div>

                    {/* พาหนะส่วนตัว (เพิ่มได้หลายคัน) */}
                    <div className="bg-[#0B1528] p-4 rounded-lg border border-amber-500/40 space-y-3 text-xs">
                        <div className="flex justify-between items-center">
                            <span className="font-bold text-amber-300 flex items-center gap-1.5"><Car className="w-4 h-4" /> ขออนุญาตใช้พาหนะส่วนตัว (เพิ่มได้หลายคัน)</span>
                            <button type="button" onClick={addPrivateVehicle} className="px-3 py-1 bg-amber-600 hover:bg-amber-500 text-white rounded font-bold flex items-center gap-1">
                                <Plus className="w-3.5 h-3.5" /> เพิ่มพาหนะส่วนตัว
                            </button>
                        </div>
                        {privateVehicles.map((v, idx) => (
                            <div key={idx} className="bg-[#002B49] p-3 rounded-lg border border-gray-700 space-y-2">
                                <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
                                    <div className="md:col-span-2">
                                        <select value={v.vehicle_subtype} onChange={e => updatePrivateVehicle(idx, { vehicle_subtype: e.target.value as any })} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white">
                                            <option value="PRIVATE_CAR">รถยนต์ (4 บ./กม.)</option>
                                            <option value="PRIVATE_MOTO">จยย. (2 บ./กม.)</option>
                                        </select>
                                    </div>
                                    <div className="md:col-span-2">
                                        <select value={v.owner_emp_code} onChange={e => updatePrivateVehicle(idx, { owner_emp_code: e.target.value })} className="w-full bg-[#0B1528] border border-amber-500/50 rounded px-2 py-1.5 text-amber-200">
                                            <option value="">-- ผู้ครอบครองรถ --</option>
                                            {(travelers.length > 0 ? travelers : allEmployees).map((e: any) => (
                                                <option key={e.emp_code} value={e.emp_code}>{e.full_name || getEmpLabel(e)}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div className="md:col-span-2">
                                        <input type="text" value={v.brand || ''} onChange={e => updatePrivateVehicle(idx, { brand: e.target.value })} placeholder="ยี่ห้อรถ เช่น Toyota" className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white" />
                                    </div>
                                    <div className="md:col-span-2">
                                        <input type="text" value={v.plate} onChange={e => updatePrivateVehicle(idx, { plate: e.target.value })} placeholder="ทะเบียนรถ" className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white" />
                                    </div>
                                    <div className="md:col-span-2">
                                        <input type="number" value={v.distance_km} onChange={e => updatePrivateVehicle(idx, { distance_km: Number(e.target.value) })} placeholder="กม.ไป-กลับ" className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-right font-mono text-white" />
                                    </div>
                                    <div className="md:col-span-2 flex items-center justify-end gap-2">
                                        <span className="font-mono font-bold text-[#98FB98] whitespace-nowrap">
                                            {v.compensation.toLocaleString('th-TH')} ฿
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const next = privateVehicles.filter((_, i) => i !== idx)
                                                setPrivateVehicles(next)
                                                syncPrivateCompToTravelers(next)
                                            }}
                                            className="text-red-400 hover:text-red-300"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                    <select onChange={e => e.target.value && updatePrivateVehicle(idx, { reason: e.target.value })} value="" className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-gray-300">
                                        <option value="">-- เลือกเหตุผลความจำเป็นมาตรฐาน (เติมลงช่องขวา) --</option>
                                        {PRIVATE_VEHICLE_REASONS.map((r, ri) => <option key={ri} value={r}>{r}</option>)}
                                    </select>
                                    <input type="text" value={v.reason} onChange={e => updatePrivateVehicle(idx, { reason: e.target.value })} placeholder="พิมพ์แก้ไขหรือเพิ่มเติมเหตุผลความจำเป็น..." className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white" />
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* รถยนต์ส่วนกลาง (รถราชการ) */}
                    <div className="bg-[#0B1528] p-4 rounded-lg border border-blue-500/40 space-y-3 text-xs">
                        <div className="flex flex-wrap justify-between items-center gap-2">
                            <label className="flex items-center gap-2 cursor-pointer font-bold text-blue-300">
                                <input type="checkbox" checked={form.use_gov_vehicle} onChange={e => setForm(p => ({ ...p, use_gov_vehicle: e.target.checked }))} className="w-4 h-4 accent-blue-500" />
                                <Bus className="w-4 h-4" /> <span>ขออนุญาตใช้รถยนต์ส่วนกลาง (รถราชการ)</span>
                            </label>
                            {form.use_gov_vehicle && (
                                <button type="button" onClick={addGovVehicle} className="px-3 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded font-bold flex items-center gap-1">
                                    <Plus className="w-3.5 h-3.5" /> เพิ่มรถส่วนกลาง
                                </button>
                            )}
                        </div>
                        {form.use_gov_vehicle && govVehicles.map((g, idx) => (
                            <div key={idx} className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center bg-[#002B49] p-2.5 rounded border border-gray-700">
                                <div className="md:col-span-3">
                                    <select value={g.vehicle_id} onChange={e => updateGovVehicle(idx, { vehicle_id: e.target.value })} className="w-full bg-[#0B1528] border border-blue-400/60 rounded px-2 py-1.5 text-white">
                                        <option value="">-- เลือกรถส่วนกลาง --</option>
                                        {(master?.vehicles || []).map((v: any) => (
                                            <option key={v.id} value={v.id}>{v.vehicle_name} ({v.license_plate})</option>
                                        ))}
                                    </select>
                                </div>
                                <div className="md:col-span-2">
                                    <input type="text" value={g.plate} onChange={e => updateGovVehicle(idx, { plate: e.target.value })} placeholder="ทะเบียนรถ" className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white" />
                                </div>
                                <div className="md:col-span-2">
                                    <input type="text" value={g.driver_name || ''} onChange={e => updateGovVehicle(idx, { driver_name: e.target.value })} placeholder="ชื่อพนักงานขับรถ" className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white" />
                                </div>
                                <div className="md:col-span-2">
                                    <input type="number" value={g.fuel_estimate} onChange={e => updateGovVehicle(idx, { fuel_estimate: Number(e.target.value) })} placeholder="ค่าน้ำมัน (฿)" className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-right font-mono text-[#98FB98]" />
                                </div>
                                <div className="md:col-span-2">
                                    <select value={g.fuel_pay_mode} onChange={e => updateGovVehicle(idx, { fuel_pay_mode: e.target.value as any })} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-amber-200">
                                        <option value="CASH_LOAN">ยืมเงินสดซื้อน้ำมัน</option>
                                        <option value="BILL">บิลน้ำมันหน่วยงาน</option>
                                    </select>
                                </div>
                                <div className="md:col-span-1 text-right">
                                    <button type="button" onClick={() => setGovVehicles(prev => prev.filter((_, i) => i !== idx))} className="text-red-400 hover:text-red-300"><Trash2 className="w-4 h-4" /></button>
                                </div>
                            </div>
                        ))}
                    </div>
                </section>

                {/* 3. คณะผู้เดินทาง & ประมาณการค่าใช้จ่ายรายคน */}
                <section className="bg-[#002B49] border border-teal-500/50 rounded-xl p-5 shadow-xl space-y-3">
                    <div className="flex justify-between items-center border-b border-gray-700 pb-2">
                        <h2 className="text-sm font-bold text-[#98FB98] flex items-center gap-2">
                            <Users className="w-4 h-4" /> 3. คณะผู้เดินทาง &amp; ประมาณการค่าใช้จ่ายรายคน
                        </h2>

                        <div className="flex flex-wrap gap-2">
                            <button type="button" onClick={importAllEmployees} className="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 rounded-lg text-xs font-bold flex items-center gap-1">
                                <Users className="w-4 h-4" /> นำเข้าบุคลากรทุกคน ({allEmployees.length} คน / OD)
                            </button>
                            <button type="button" onClick={addTraveler} className="px-3 py-1.5 bg-[#008080] hover:bg-[#006666] rounded-lg text-xs font-bold flex items-center gap-1">
                                <Plus className="w-4 h-4" /> เพิ่มผู้เดินทาง
                            </button>
                        </div>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-xs border-collapse">
                            <thead>
                                <tr className="bg-[#0B1528] text-teal-300 border-b border-gray-700">
                                    <th className="p-2 text-left min-w-[180px]">ชื่อ-สกุล</th>
                                    <th className="p-2 w-28">สิทธิ์ (อัตโนมัติ)</th>
                                    <th className="p-2 w-20">หักอาหาร</th>
                                    <th className="p-2 w-24 text-right">เบี้ยเลี้ยง (฿)</th>
                                    {form.is_overnight && <th className="p-2 w-24 text-right">ที่พัก/คืน</th>}
                                    {form.is_overnight && <th className="p-2 w-24 text-right">รวมที่พัก (฿)</th>}
                                    <th className="p-2 w-24 text-right">พาหนะ (฿)</th>
                                    <th className="p-2 w-24 text-right">ลงทะเบียน (฿)</th>
                                    <th className="p-2 w-8"></th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-700/60">
                                {travelers.map((t, idx) => (
                                    <tr key={idx}>
                                        <td className="p-1.5">
                                            <select value={t.emp_code} onChange={e => selectTravelerEmp(idx, e.target.value)} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white">
                                                <option value="">-- เลือกบุคลากร --</option>
                                                {allEmployees.map((e: any) => <option key={e.emp_code} value={e.emp_code}>{getEmpLabel(e)}</option>)}
                                            </select>
                                        </td>
                                        <td className="p-1.5">
                                            <select value={t.rank_type} onChange={e => updateTraveler(idx, { rank_type: e.target.value as RankType }, true)} className="w-full bg-[#0B1528] border border-gray-600 rounded px-1.5 py-1.5 text-white">
                                                <option value="A">240 (ทั่วไป)</option>
                                                <option value="B">270 (เชี่ยวชาญ+)</option>
                                            </select>
                                        </td>
                                        <td className="p-1.5">
                                            <input type="number" min={0} value={t.meal_deduct_count} onChange={e => updateTraveler(idx, { meal_deduct_count: Math.max(0, Number(e.target.value)) })} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-center font-mono" />
                                        </td>
                                        <td className="p-1.5 text-right font-mono text-[#98FB98] font-bold">
                                            {t.per_diem_amount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                                        </td>
                                        {form.is_overnight && (
                                            <td className="p-1.5">
                                                <input type="number" value={t.accom_rate} onChange={e => updateTraveler(idx, { accom_rate: Number(e.target.value) })} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-right font-mono" />
                                            </td>
                                        )}
                                        {form.is_overnight && (
                                            <td className="p-1.5 text-right font-mono text-amber-300 font-bold">
                                                {t.accom_amount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                                            </td>
                                        )}
                                        <td className="p-1.5">
                                            <input type="number" value={t.transport_amount} onChange={e => updateTraveler(idx, { transport_amount: Number(e.target.value) })} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-right font-mono" />
                                        </td>
                                        <td className="p-1.5">
                                            <input type="number" value={t.reg_fee} onChange={e => updateTraveler(idx, { reg_fee: Number(e.target.value) })} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-right font-mono" />
                                        </td>
                                        <td className="p-1.5 text-center">
                                            <button type="button" onClick={() => setTravelers(prev => prev.filter((_, i) => i !== idx))} className="text-red-400 hover:text-red-300"><Trash2 className="w-4 h-4" /></button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    <div className="flex flex-wrap justify-end items-center gap-4 pt-2 text-sm font-bold border-t border-gray-700">
                        {totals.govFuelTotal > 0 && <span className="text-blue-300">ค่าน้ำมันรถส่วนกลาง: {totals.govFuelTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿</span>}
                        <span className="text-gray-300">รวมประมาณการทั้งสิ้น:</span>
                        <span className="text-xl font-mono text-[#98FB98]">{totals.grand.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</span>
                    </div>
                </section>

                {/* 4. แหล่งเงิน & สัญญาการยืมเงิน */}
                <section className="bg-[#002B49] border border-amber-500/50 rounded-xl p-5 shadow-xl space-y-4">
                    <div className="flex flex-wrap justify-between items-center gap-2 border-b border-gray-700 pb-2">
                        <h2 className="text-sm font-bold text-amber-300 flex items-center gap-2">
                            <Wallet className="w-4 h-4" /> 4. แหล่งเงิน &amp; แนบสัญญาการยืมเงิน (แบบ 8500)
                        </h2>
                        <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-amber-200 bg-amber-900/40 px-3 py-1.5 rounded-lg border border-amber-400/50">
                            <input type="checkbox" checked={form.is_loan_requested} onChange={e => setForm(p => ({ ...p, is_loan_requested: e.target.checked }))} className="w-4 h-4 accent-amber-500" />
                            <span>ขอยืมเงินราชการ (ยอดขอยืม {totals.loanable.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท)</span>
                        </label>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        <div>
                            <label className="text-gray-300 block mb-1">ขอเบิกจ่ายจากแหล่งเงิน</label>
                            <select value={form.fund_type} onChange={e => setForm(p => ({ ...p, fund_type: e.target.value }))} className="w-full bg-[#0B1528] border border-teal-500/60 rounded px-2.5 py-2 text-white">
                                {fundTypeOptions.map(f => <option key={f} value={f}>{f}</option>)}
                            </select>
                        </div>
                    </div>

                    {form.is_loan_requested && (
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs bg-[#0B1528] p-4 rounded-lg border border-amber-500/40">
                            <div>
                                <label className="text-amber-300 block mb-1">เลขที่สัญญาการยืมเงิน</label>
                                <input type="text" value={loanForm.loan_no} onChange={e => setLoanForm(p => ({ ...p, loan_no: e.target.value }))} className="w-full bg-[#002B49] border border-amber-400/60 rounded px-2.5 py-2 text-amber-300 font-bold" />
                            </div>
                            <div>
                                <label className="text-gray-300 block mb-1">ผู้ยืมเงิน</label>
                                <select value={loanForm.borrower_emp_code} onChange={e => setLoanForm(p => ({ ...p, borrower_emp_code: e.target.value }))} className="w-full bg-[#002B49] border border-gray-600 rounded px-2.5 py-2 text-white">
                                    <option value="">-- เลือกผู้ยืมเงิน --</option>
                                    {allEmployees.map((e: any) => <option key={e.emp_code} value={e.emp_code}>{getEmpLabel(e)}</option>)}
                                </select>
                            </div>
                            <div>
                                <label className="text-gray-300 block mb-1">วันที่ยื่นสัญญา</label>
                                <input type="date" value={loanForm.loan_date} onChange={e => setLoanForm(p => ({ ...p, loan_date: e.target.value }))} className="w-full bg-[#E8F8F5] text-[#002B49] font-bold rounded px-2.5 py-1.5" />
                            </div>
                            <div>
                                <label className="text-gray-300 block mb-1">ครบกำหนดส่งใช้ (15 วัน)</label>
                                <input type="date" value={loanForm.due_date} onChange={e => setLoanForm(p => ({ ...p, due_date: e.target.value }))} className="w-full bg-[#E8F8F5] text-[#002B49] font-bold rounded px-2.5 py-1.5" />
                            </div>
                        </div>
                    )}
                </section>

                <div className="flex justify-end">
                    <button type="button" disabled={isSaving} onClick={handleSave} className="px-8 py-3 bg-[#008080] hover:bg-[#006666] disabled:opacity-40 text-white font-bold rounded-lg shadow-lg border border-[#98FB98] flex items-center gap-2">
                        {isSaving ? <Save className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />}
                        บันทึกและพิมพ์ชุดเอกสาร A4
                    </button>
                </div>
            </main>
        </div>
    )
}
export default function TravelRequestFormPage() {
    return (
        <Suspense
            fallback={
                <div className="min-h-screen bg-[#0B1528] text-teal-400 flex justify-center items-center font-bold">
                    กำลังโหลดข้อมูลคำขอไปราชการ...
                </div>
            }
        >
            <TravelRequestFormContent />
        </Suspense>
    )
}