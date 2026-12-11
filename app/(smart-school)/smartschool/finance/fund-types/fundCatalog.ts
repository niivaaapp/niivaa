export type ReportGroupCode =
    | 'SUBSIDY'
    | 'REV_TUITION'
    | 'REV_DONATION'
    | 'REV_OTHER'
    | 'OTHER_DEPOSIT'

export interface FundTemplateItem {
    ref_code: string
    default_name: string
    report_group: ReportGroupCode
    sort_order: number
    is_system_core?: boolean
    default_active?: boolean
    note?: string
    max_rate_hint?: number
}

export const REPORT_GROUP_META: {
    code: ReportGroupCode
    label: string
    shortLabel: string
    description: string
}[] = [
    {
        code: 'SUBSIDY',
        label: '1. เงินอุดหนุนทั่วไป (สพฐ./ต้นสังกัด)',
        shortLabel: 'เงินอุดหนุนทั่วไป',
        description: 'เงินที่โรงเรียนได้รับโอนจาก สพฐ. เรียงลำดับการแสดงผลในรายงานเงินคงเหลือประจำวัน'
    },
    {
        code: 'REV_TUITION',
        label: '2. รายได้สถานศึกษา: เงินบำรุงการศึกษา (ศธ. 2554)',
        shortLabel: 'เงินบำรุงการศึกษา',
        description: 'ติ๊กเลือกเฉพาะหมวด/ข้อย่อยที่เขตพื้นที่ฯ อนุมัติให้จัดเก็บจริง และปรับแก้ชื่อย่อได้'
    },
    {
        code: 'REV_DONATION',
        label: '3. รายได้สถานศึกษา: เงินบริจาค / ระดมทรัพยากร',
        shortLabel: 'เงินบริจาค/ระดมฯ',
        description: 'เงินบริจาคมีวัตถุประสงค์ชัดแจ้ง ไม่ชัดแจ้ง และกองทุนพัฒนาการศึกษาของโรงเรียน'
    },
    {
        code: 'REV_OTHER',
        label: '4. รายได้สถานศึกษา: ค่าบำรุงสถานที่และอื่นๆ',
        shortLabel: 'ค่าบำรุงสถานที่/อื่นๆ',
        description: 'ค่าบำรุงสถานที่ ค่าปรับผิดสัญญา จำหน่ายพัสดุ และดอกเบี้ยเงินรายได้สถานศึกษา'
    },
    {
        code: 'OTHER_DEPOSIT',
        label: '5. เงินฝากอื่น / เงินนอกงบประมาณ',
        shortLabel: 'เงินฝากอื่น/นอกงบฯ',
        description: 'ภาษีหัก ณ ที่จ่าย หลักประกันสัญญา กสศ. กยศ. ลูกเสือ ยุวกาชาด และเงินอุดหนุน อปท.'
    }
]

export const FUND_CATALOG: FundTemplateItem[] = [
    // ================= 1. เงินอุดหนุนทั่วไป (เรียง 1-7 ตามรายงานประจำวัน) =================
    { ref_code: 'SUB-01', default_name: 'เงินอุดหนุนรายหัว', report_group: 'SUBSIDY', sort_order: 10, default_active: true },
    { ref_code: 'SUB-02', default_name: 'เงินปัจจัยพื้นฐานฯ', report_group: 'SUBSIDY', sort_order: 20, default_active: true },
    { ref_code: 'SUB-03', default_name: 'เงินค่าอาหารนักเรียนพักนอน', report_group: 'SUBSIDY', sort_order: 30, default_active: false, note: 'เปิดใช้งานเฉพาะโรงเรียนที่มีนักเรียนพักนอน' },
    { ref_code: 'SUB-04', default_name: 'เงินค่าอุปกรณ์การเรียน', report_group: 'SUBSIDY', sort_order: 40, default_active: true },
    { ref_code: 'SUB-05', default_name: 'เงินค่าเครื่องแบบนักเรียน', report_group: 'SUBSIDY', sort_order: 50, default_active: true },
    { ref_code: 'SUB-06', default_name: 'เงินค่าหนังสือเรียน', report_group: 'SUBSIDY', sort_order: 60, default_active: true },
    { ref_code: 'SUB-07', default_name: 'ค่ากิจกรรมพัฒนาผู้เรียน', report_group: 'SUBSIDY', sort_order: 70, default_active: true },

    // ================= 2. เงินบำรุงการศึกษา ตามประกาศ ศธ. 2554 =================
    { ref_code: 'MOE54-G19', default_name: 'ค่าคู่มือนักเรียน (ก.19)', report_group: 'REV_TUITION', sort_order: 110, note: 'จัดทำลักษณะพิเศษอย่างมีคุณภาพ' },
    { ref_code: 'MOE54-G20', default_name: 'ค่าบัตรประจำตัวนักเรียน (ก.20)', report_group: 'REV_TUITION', sort_order: 120 },
    { ref_code: 'MOE54-G21', default_name: 'ค่าปฐมนิเทศนักเรียน (ก.21)', report_group: 'REV_TUITION', sort_order: 130 },
    { ref_code: 'MOE54-G22', default_name: 'ค่าวารสารโรงเรียน (ก.22)', report_group: 'REV_TUITION', sort_order: 140 },

    { ref_code: 'MOE54-KH1-J', default_name: 'บำรุงห้องเรียนพิเศษ EP (อนุบาล-ม.ต้น)', report_group: 'REV_TUITION', sort_order: 150, max_rate_hint: 35000, note: 'ไม่เกิน 35,000 บาท/คน/ภาคเรียน' },
    { ref_code: 'MOE54-KH1-S', default_name: 'บำรุงห้องเรียนพิเศษ EP (ม.ปลาย)', report_group: 'REV_TUITION', sort_order: 160, max_rate_hint: 40000, note: 'ไม่เกิน 40,000 บาท/คน/ภาคเรียน' },
    { ref_code: 'MOE54-KH2-J', default_name: 'บำรุงห้องเรียนพิเศษ MEP (อนุบาล-ม.ต้น)', report_group: 'REV_TUITION', sort_order: 170, max_rate_hint: 17500, note: 'ไม่เกิน 17,500 บาท/คน/ภาคเรียน' },
    { ref_code: 'MOE54-KH2-S', default_name: 'บำรุงห้องเรียนพิเศษ MEP (ม.ปลาย)', report_group: 'REV_TUITION', sort_order: 180, max_rate_hint: 20000, note: 'ไม่เกิน 20,000 บาท/คน/ภาคเรียน' },
    { ref_code: 'MOE54-KH3', default_name: 'บำรุงห้องเรียนพิเศษวิชาการ/SME (ข.3)', report_group: 'REV_TUITION', sort_order: 190, note: 'เท่าที่จ่ายจริงตามความจำเป็น (ด้านภาษาไม่เกินครึ่งของ MEP)' },

    { ref_code: 'MOE54-K1', default_name: 'โครงการพัฒนาทักษะความถนัดนอกเวลาเรียน (ค.1)', report_group: 'REV_TUITION', sort_order: 210, note: 'รวมข้อ ค.1-ค.4 ไม่เกิน 1,250 บาท/ภาคเรียน' },
    { ref_code: 'MOE54-K2', default_name: 'ค่าจ้างครูชาวต่างประเทศ (ค.2)', report_group: 'REV_TUITION', sort_order: 220, note: 'รวมข้อ ค.1-ค.4 ไม่เกิน 1,250 บาท/ภาคเรียน' },
    { ref_code: 'MOE54-K3', default_name: 'ค่าตอบแทนวิทยากรภายนอก (ค.3)', report_group: 'REV_TUITION', sort_order: 230, note: 'รวมข้อ ค.1-ค.4 ไม่เกิน 1,250 บาท/ภาคเรียน' },
    { ref_code: 'MOE54-K4', default_name: 'ค่าเรียนปรับพื้นฐานความรู้ (ค.4)', report_group: 'REV_TUITION', sort_order: 240, note: 'รวมข้อ ค.1-ค.4 ไม่เกิน 1,250 บาท/ภาคเรียน' },

    { ref_code: 'MOE54-NG1', default_name: 'ค่าจ้างครูเชี่ยวชาญสาขาเฉพาะ (ง.1)', report_group: 'REV_TUITION', sort_order: 250 },
    { ref_code: 'MOE54-NG2', default_name: 'ค่าสาธารณูปโภคห้องเรียนปรับอากาศ (ง.2)', report_group: 'REV_TUITION', sort_order: 260 },
    { ref_code: 'MOE54-NG3', default_name: 'ค่าสอนคอมพิวเตอร์เกินมาตรฐาน (ง.3)', report_group: 'REV_TUITION', sort_order: 270 },
    { ref_code: 'MOE54-NG4', default_name: 'ค่าจัดโครงการ/กิจกรรมเกินมาตรฐาน (ง.4)', report_group: 'REV_TUITION', sort_order: 280 },
    { ref_code: 'MOE54-NG5', default_name: 'ค่าทัศนศึกษาแหล่งเรียนรู้เกินมาตรฐาน (ง.5)', report_group: 'REV_TUITION', sort_order: 290 },

    { ref_code: 'MOE54-J1', default_name: 'ค่าประกันชีวิตนักเรียน (จ.1)', report_group: 'REV_TUITION', sort_order: 310 },
    { ref_code: 'MOE54-J2', default_name: 'ค่าจ้างบุคลากรปฏิบัติงานในสถานศึกษา (จ.2)', report_group: 'REV_TUITION', sort_order: 320 },
    { ref_code: 'MOE54-J3', default_name: 'ค่าตรวจสุขภาพนักเรียนกรณีพิเศษ (จ.3)', report_group: 'REV_TUITION', sort_order: 330 },
    { ref_code: 'MOE54-J4', default_name: 'ค่าอาหารนักเรียน (จ.4)', report_group: 'REV_TUITION', sort_order: 340 },
    { ref_code: 'MOE54-J5', default_name: 'ค่าหอพักนักเรียน (จ.5)', report_group: 'REV_TUITION', sort_order: 350 },
    { ref_code: 'MOE54-J6', default_name: 'ค่าซักรีดนักเรียน (จ.6)', report_group: 'REV_TUITION', sort_order: 360 },

    // ================= 3. เงินบริจาค / เงินระดมทรัพยากร =================
    { ref_code: 'DON-01', default_name: 'เงินบริจาคมีวัตถุประสงค์ชัดแจ้ง', report_group: 'REV_DONATION', sort_order: 410, note: 'รวมเงินระดมทรัพยากรตามโครงการที่มีวัตถุประสงค์เฉพาะ' },
    { ref_code: 'DON-02', default_name: 'เงินบริจาคมีวัตถุประสงค์ไม่ชัดแจ้ง', report_group: 'REV_DONATION', sort_order: 420, note: 'มอบให้โรงเรียนเพื่อพัฒนาการศึกษาโดยไม่เจาะจง' },
    { ref_code: 'DON-03', default_name: 'เงินกองทุนพัฒนาการศึกษา', report_group: 'REV_DONATION', sort_order: 430 },

    // ================= 4. ค่าบำรุงสถานที่และอื่นๆ =================
    { ref_code: 'REV-01', default_name: 'เงินรายได้สถานศึกษา', report_group: 'REV_OTHER', sort_order: 510, default_active: true, note: 'บัญชีรวมรายได้สถานศึกษาทั่วไป' },
    { ref_code: 'REV-02', default_name: 'ค่าบำรุงสถานที่/รายได้อื่น', report_group: 'REV_OTHER', sort_order: 520 },
    { ref_code: 'REV-03', default_name: 'เงินค่าปรับตามสัญญา', report_group: 'REV_OTHER', sort_order: 530 },
    { ref_code: 'REV-04', default_name: 'เงินจำหน่ายพัสดุเงินรายได้สถานศึกษา', report_group: 'REV_OTHER', sort_order: 540 },
    { ref_code: 'REV-05', default_name: 'ดอกเบี้ยเงินรายได้สถานศึกษา', report_group: 'REV_OTHER', sort_order: 550 },

    // ================= 5. เงินฝากอื่น / เงินนอกงบประมาณ =================
    { ref_code: 'SYS-TAX', default_name: 'เงินภาษีหัก ณ ที่จ่าย', report_group: 'OTHER_DEPOSIT', sort_order: 610, is_system_core: true, default_active: true, note: 'ระบบหลัก (ห้ามลบ — เชื่อมทะเบียน ภงด.)' },
    { ref_code: 'SYS-GUAR', default_name: 'เงินหลักประกันสัญญา', report_group: 'OTHER_DEPOSIT', sort_order: 620, is_system_core: true, default_active: true, note: 'ระบบหลัก (ห้ามลบ — แสดงฝั่งซ้ายรายงานประจำวัน)' },
    { ref_code: 'DEP-REV', default_name: 'เงินรายได้แผ่นดิน', report_group: 'OTHER_DEPOSIT', sort_order: 630, default_active: true },
    { ref_code: 'DEP-EEF', default_name: 'เงิน กสศ', report_group: 'OTHER_DEPOSIT', sort_order: 640 },
    { ref_code: 'DEP-SLF', default_name: 'เงิน กยศ', report_group: 'OTHER_DEPOSIT', sort_order: 650 },
    { ref_code: 'DEP-SCOUT', default_name: 'เงินบำรุงลูกเสือ', report_group: 'OTHER_DEPOSIT', sort_order: 660 },
    { ref_code: 'DEP-RED', default_name: 'เงินบำรุงยุวกาชาด', report_group: 'OTHER_DEPOSIT', sort_order: 670 },
    { ref_code: 'DEP-LAO', default_name: 'เงินอุดหนุน อปท.', report_group: 'OTHER_DEPOSIT', sort_order: 680 }
]