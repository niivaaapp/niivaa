export type DomainType = 'SUBJECT' | 'LEARNER_DEV' | 'CHARACTER'

export type MediaFormatCode =
    | 'GRAPHIC'
    | 'DIAGRAM'
    | 'FLASHCARD'
    | 'SLIDE'
    | 'VIDEO'
    | 'WORKSHEET'
    | 'KNOWLEDGE_SHEET'
    | 'WEBPAGE'
    | 'INTERACTIVE'

export type StorageProviderCode = 'GDRIVE' | 'YOUTUBE' | 'CANVA' | 'DIRECT_UPLOAD' | 'WEB_LINK'

export const LEARNING_AREAS_8 = [
    'กลุ่มสาระการเรียนรู้ภาษาไทย',
    'กลุ่มสาระการเรียนรู้คณิตศาสตร์',
    'กลุ่มสาระการเรียนรู้วิทยาศาสตร์และเทคโนโลยี',
    'กลุ่มสาระการเรียนรู้สังคมศึกษา ศาสนา และวัฒนธรรม',
    'กลุ่มสาระการเรียนรู้สุขศึกษาและพลศึกษา',
    'กลุ่มสาระการเรียนรู้ศิลปะ',
    'กลุ่มสาระการเรียนรู้การงานอาชีพ',
    'กลุ่มสาระการเรียนรู้ภาษาต่างประเทศ'
]

export const LEARNER_DEV_ACTIVITIES = [
    'กิจกรรมแนะแนว',
    'กิจกรรมลูกเสือ / เนตรนารี / ยุวกาชาด / ผู้บำเพ็ญประโยชน์',
    'กิจกรรมชุมนุม / ชมรม',
    'กิจกรรมเพื่อสังคมและสาธารณประโยชน์'
]

export const DESIRABLE_CHARACTERISTICS_8 = [
    '1. รักชาติ ศาสน์ กษัตริย์',
    '2. ซื่อสัตย์สุจริต',
    '3. มีวินัย',
    '4. ใฝ่เรียนรู้',
    '5. อยู่อย่างพอเพียง',
    '6. มุ่งมั่นในการทำงาน',
    '7. รักความเป็นไทย',
    '8. มีจิตสาธารณะ'
]

export const GRADE_LEVEL_OPTIONS = [
    'อนุบาล 1–3',
    'ป.1', 'ป.2', 'ป.3', 'ป.4', 'ป.5', 'ป.6',
    'ม.1', 'ม.2', 'ม.3', 'ม.4', 'ม.5', 'ม.6',
    'ปวช.1', 'ปวช.2', 'ปวช.3', 'ปวส.1', 'ปวส.2',
    'สกร. ประถม', 'สกร. ม.ต้น', 'สกร. ม.ปลาย',
    'ทุกระดับชั้น'
]

export const MEDIA_FORMATS: { code: MediaFormatCode; label: string; shortLabel: string; hint: string }[] = [
    { code: 'SLIDE', label: 'สไลด์นำเสนอ (PowerPoint / Google Slides / Canva)', shortLabel: 'สไลด์นำเสนอ', hint: 'ไฟล์ .pptx, Google Slides หรือลิงก์นำเสนอ Canva' },
    { code: 'VIDEO', label: 'วิดีโอการสอน / คลิปสั้น (YouTube / MP4)', shortLabel: 'วิดีโอการสอน', hint: 'ลิงก์ YouTube หรือวิดีโอใน Google Drive' },
    { code: 'GRAPHIC', label: 'รูปภาพ / ภาพกราฟิก / อินโฟกราฟิก', shortLabel: 'ภาพกราฟิก', hint: 'โปสเตอร์สรุปความรู้ อินโฟกราฟิก 1 หน้า' },
    { code: 'DIAGRAM', label: 'แผนภาพ / แผนภูมิ / ผังมโนทัศน์ (Mind Map)', shortLabel: 'แผนภาพ/แผนภูมิ', hint: 'ผังกระบวนการ แผนภูมิเปรียบเทียบ' },
    { code: 'FLASHCARD', label: 'บัตรแฟลชการ์ด (Flashcard / บัตรคำ)', shortLabel: 'แฟลชการ์ด', hint: 'ชุดบัตรคำศัพท์ สูตร หรือถาม-ตอบทบทวน' },
    { code: 'WORKSHEET', label: 'ใบงาน / แบบฝึกทักษะ', shortLabel: 'ใบงาน', hint: 'เอกสารใบงาน PDF / รูปภาพ / Google Docs' },
    { code: 'KNOWLEDGE_SHEET', label: 'ใบความรู้ / เอกสารประกอบการเรียน', shortLabel: 'ใบความรู้', hint: 'เอกสารสรุปเนื้อหาบทเรียน PDF / E-Book' },
    { code: 'WEBPAGE', label: 'เว็บเพจ / บทความออนไลน์', shortLabel: 'เว็บเพจ/บทความ', hint: 'หน้าเว็บเนื้อหาการเรียนรู้หรือบทความวิชาการ' },
    { code: 'INTERACTIVE', label: 'สื่อเชิงโต้ตอบ / เกมการศึกษา / แบบทดสอบ', shortLabel: 'สื่อเชิงโต้ตอบ', hint: 'Wordwall, Kahoot, Quizizz, HTML5 Interactive' }
]

/**
 * แปลงลิงก์ Google Drive / YouTube / Canva ให้พร้อมเปิดพรีวิวในหน้าต่างแอปทันที
 */
export function parseSmartMediaUrl(rawUrl: string): {
    provider: StorageProviderCode
    cleanUrl: string
    embedUrl: string
} {
    const url = String(rawUrl || '').trim()
    if (!url) return { provider: 'WEB_LINK', cleanUrl: '', embedUrl: '' }

    // 1) YouTube
    const ytMatch = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/)
    if (ytMatch?.[1]) {
        return {
            provider: 'YOUTUBE',
            cleanUrl: url,
            embedUrl: `https://www.youtube.com/embed/${ytMatch[1]}`
        }
    }

    // 2) Google Drive (File / Docs / Slides / Sheets)
    const driveFileMatch = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/)
    if (driveFileMatch?.[1]) {
        return {
            provider: 'GDRIVE',
            cleanUrl: url,
            embedUrl: `https://drive.google.com/file/d/${driveFileMatch[1]}/preview`
        }
    }
    const googleDocMatch = url.match(/docs\.google\.com\/(document|presentation|spreadsheets)\/d\/([a-zA-Z0-9_-]+)/)
    if (googleDocMatch?.[1] && googleDocMatch?.[2]) {
        return {
            provider: 'GDRIVE',
            cleanUrl: url,
            embedUrl: `https://docs.google.com/${googleDocMatch[1]}/d/${googleDocMatch[2]}/preview`
        }
    }

    // 3) Canva
    if (url.includes('canva.com/design/')) {
        const base = url.split('?')[0].replace(/\/edit$/, '/view')
        return {
            provider: 'CANVA',
            cleanUrl: url,
            embedUrl: `${base}?embed`
        }
    }

    return {
        provider: 'WEB_LINK',
        cleanUrl: url,
        embedUrl: url
    }
}