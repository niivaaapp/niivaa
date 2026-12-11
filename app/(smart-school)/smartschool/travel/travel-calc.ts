export type RankType = 'A' | 'B' // A = ระดับ 1-8 (ครูผู้ช่วย-เชี่ยวชาญ), B = ระดับ 9 ขึ้นไป (ผู้บริหารระดับสูง/เชี่ยวชาญพิเศษ)
export type VehicleType = 'PRIVATE_CAR' | 'PRIVATE_MOTO' | 'BUS' | 'TRAIN' | 'PLANE' | 'HIRED_CAR' | 'GOV_CAR'
export type AccommodationMode = 'NONE' | 'LUMP_SUM' | 'ACTUAL_SINGLE' | 'ACTUAL_DOUBLE'

export interface EntitlementRates {
    perDiem: number         // อัตราเบี้ยเลี้ยงเหมาจ่าย/วัน
    accomLumpSum: number    // ค่าเช่าที่พักเหมาจ่าย/คืน
    accomSingleMax: number  // ค่าเช่าที่พักจ่ายจริง (พักเดี่ยว)/คืน
    accomDoubleMax: number  // ค่าเช่าที่พักจ่ายจริง (พักคู่)/คน/คืน
}

/**
 * 1. อัตราสิทธิ์ตาม พ.ร.ฎ. ค่าใช้จ่ายในการเดินทางไปราชการ (ฉบับที่ 8) พ.ศ. 2553 และระเบียบฯ
 */
export function getEntitlementRates(rankType: RankType = 'A'): EntitlementRates {
    if (rankType === 'B') {
        return {
            perDiem: 270,
            accomLumpSum: 1200,
            accomSingleMax: 2200,
            accomDoubleMax: 1200
        }
    }
    return {
        perDiem: 240,
        accomLumpSum: 800,
        accomSingleMax: 1500,
        accomDoubleMax: 850
    }
}

/**
 * 2. นับชั่วโมง นับวันเบี้ยเลี้ยง และจำนวนคืนที่พัก ตามมาตรา 16 แห่ง พ.ร.ฎ.ฯ
 * - กรณีพักแรม: นับ 24 ชม. = 1 วัน, เศษเกิน 12 ชม. นับเป็น 1 วัน (ไม่เกิน 12 ชม. ไม่นับเพิ่ม)
 * - กรณีไม่พักแรม (ไป-กลับ): เกิน 12 ชม. = 1 วัน, เกิน 6 ชม. แต่ไม่เกิน 12 ชม. = 0.5 วัน, <= 6 ชม. = 0 วัน
 */
export function calculateTravelDuration(
    departDatetime: string,
    returnDatetime: string,
    isOvernight: boolean
) {
    if (!departDatetime || !returnDatetime) {
        return { totalHours: 0, fullDays: 0, remHours: 0, perDiemDays: 0, nights: 0 }
    }

    const start = new Date(departDatetime)
    const end = new Date(returnDatetime)
    const diffMs = end.getTime() - start.getTime()

    if (isNaN(diffMs) || diffMs <= 0) {
        return { totalHours: 0, fullDays: 0, remHours: 0, perDiemDays: 0, nights: 0 }
    }

    const totalHours = Number((diffMs / (1000 * 60 * 60)).toFixed(2))
    const fullDays = Math.floor(totalHours / 24)
    const remHours = Number((totalHours - fullDays * 24).toFixed(2))

    let perDiemDays = 0
    let nights = 0

    if (isOvernight) {
        perDiemDays = remHours > 12 ? fullDays + 1 : fullDays
        // คำนวณจำนวนคืนจากส่วนต่างวันที่ปฏิทิน
        const d1 = new Date(start.getFullYear(), start.getMonth(), start.getDate())
        const d2 = new Date(end.getFullYear(), end.getMonth(), end.getDate())
        nights = Math.max(0, Math.round((d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24)))
    } else {
        if (totalHours > 12) perDiemDays = 1
        else if (totalHours > 6) perDiemDays = 0.5
        else perDiemDays = 0
        nights = 0
    }

    return { totalHours, fullDays, remHours, perDiemDays, nights }
}

/**
 * 3. คำนวณเบี้ยเลี้ยงสุทธิ (รองรับการหักค่าอาหารกรณีผู้จัดมีอาหารเลี้ยง มื้อละ 1/3 ของอัตราเบี้ยเลี้ยง)
 */
export function calculatePerDiemNet(
    perDiemRate: number,
    perDiemDays: number,
    mealDeductCount: number = 0
): number {
    const gross = perDiemRate * perDiemDays
    const deduct = (perDiemRate / 3) * Math.max(0, mealDeductCount)
    return Math.max(0, Number((gross - deduct).toFixed(2)))
}

/**
 * 4. คำนวณอัตราค่าเช่าที่พักตามรูปแบบที่เลือก (เหมาจ่าย vs จ่ายจริง)
 */
export function getDefaultAccomRate(rankType: RankType, mode: AccommodationMode): number {
    const rates = getEntitlementRates(rankType)
    switch (mode) {
        case 'LUMP_SUM': return rates.accomLumpSum
        case 'ACTUAL_SINGLE': return rates.accomSingleMax
        case 'ACTUAL_DOUBLE': return rates.accomDoubleMax
        case 'NONE':
        default: return 0
    }
}

/**
 * 5. คำนวณเงินชดเชยพาหนะส่วนตัว (รถยนต์ 4 บาท/กม., จักรยานยนต์ 2 บาท/กม.)
 */
export function calculateVehicleCompensation(vehicleType: VehicleType, distanceKm: number): number {
    const km = Math.max(0, Number(distanceKm) || 0)
    if (vehicleType === 'PRIVATE_CAR') return Number((km * 4).toFixed(2))
    if (vehicleType === 'PRIVATE_MOTO') return Number((km * 2).toFixed(2))
    return 0
}

/**
 * 6. คำนวณวันครบกำหนดส่งใช้เงินยืม (ภายใน 15 วัน นับแต่วันกลับมาถึง)
 */
export function calculateLoanDueDate(returnDatetime: string): string {
    if (!returnDatetime) return ''
    const d = new Date(returnDatetime)
    if (isNaN(d.getTime())) return ''
    d.setDate(d.getDate() + 15)
    return d.toISOString().split('T')[0]
}