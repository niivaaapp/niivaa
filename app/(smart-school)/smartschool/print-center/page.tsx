'use client'

import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import Link from 'next/link'
import {
    Printer, ArrowLeft, Search, Filter, FolderKanban, ExternalLink,
    RefreshCw, AlertCircle, SlidersHorizontal, CheckCircle2, Loader2
} from 'lucide-react'
import { getPrintCenterSetup, type ProjectListSummary } from './actions'

// ============================================================================
// Helpers
// ============================================================================

const THAI_SHORT_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']

const toThaiShortDate = (dateStr?: string | null) => {
    if (!dateStr) return '-'
    const m = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (!m) return dateStr
    return `${Number(m[3])} ${THAI_SHORT_MONTHS[Number(m[2]) - 1]} ${Number(m[1]) + 543}`
}

const fmtAmt = (val?: number | null) =>
    Number(val || 0).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const fmtQty = (val?: number | null) =>
    Number(val || 0).toLocaleString('th-TH', { maximumFractionDigits: 2 })

function toThaiBahtText(amount: number): string {
    const txtNum = ['ศูนย์', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า']
    const txtPos = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน', 'ล้าน']
    const convertDigits = (nStr: string): string => {
        if (!nStr || Number(nStr) === 0) return ''
        let out = ''
        const len = nStr.length
        for (let i = 0; i < len; i++) {
            const d = Number(nStr[i])
            const pos = (len - i - 1) % 6
            if (d !== 0) {
                if (pos === 1 && d === 1) out += 'สิบ'
                else if (pos === 1 && d === 2) out += 'ยี่สิบ'
                else if (pos === 0 && d === 1 && out.length > 0) out += 'เอ็ด'
                else out += txtNum[d] + txtPos[pos]
            }
            if (pos === 0 && len - i - 1 >= 6) out += 'ล้าน'
        }
        return out
    }
    const fixed = Math.abs(Number(amount || 0)).toFixed(2)
    const [intPart, decPart] = fixed.split('.')
    const bahtText = Number(intPart) === 0 ? 'ศูนย์บาท' : `${convertDigits(intPart)}บาท`
    const satangText = Number(decPart) === 0 ? 'ถ้วน' : `${convertDigits(decPart)}สตางค์`
    return bahtText + satangText
}

// ค้นหาแผ่นกระดาษ A4 ที่แสดงผลจริงภายในเอกสารของ Iframe
function findA4SheetsInDoc(doc: Document): HTMLElement[] {
    const candidates = Array.from(doc.querySelectorAll('.bg-white')) as HTMLElement[]
    const sheets = candidates.filter(el => {
        const cls = typeof el.className === 'string' ? el.className : ''
        const isA4Size = cls.includes('210mm') || cls.includes('297mm')
        if (!isA4Size) return false
        if (el.closest('[class~="print:hidden"]')) return false
        const isHiddenOnly = el.classList.contains('hidden') && !cls.includes('print:block')
        if (isHiddenOnly) return false
        return true
    })
    return sheets.filter(el => !sheets.some(other => other !== el && other.contains(el)))
}

// ฉีด CSS เข้า Iframe เพื่อซ่อนเมนูเว็บหลัก/แถบเครื่องมือ (เมื่อไม่ได้เปิดโหมดตั้งค่า) และปรับพื้นหลังให้เหมือนดู PDF
function applyEmbedCssToIframe(doc: Document, showToolbar: boolean) {
    if (!doc?.head) return
    let styleEl = doc.getElementById('pc-embed-bridge-style') as HTMLStyleElement | null
    if (!styleEl) {
        styleEl = doc.createElement('style')
        styleEl.id = 'pc-embed-bridge-style'
        doc.head.appendChild(styleEl)
    }
    styleEl.textContent = `
        html, body {
            background: transparent !important;
            margin: 0 !important;
            padding: 0 !important;
            min-height: 0 !important;
            height: auto !important;
            overflow-x: auto !important;
            overflow-y: hidden !important;
        }
        [class~="min-h-screen"] {
            min-height: 0 !important;
            padding: 8px 0 16px 0 !important;
            background: transparent !important;
        }
        [class~="hidden"][class~="print:block"] {
            display: block !important;
        }
        ${showToolbar ? `
            header, nav { display: none !important; }
        ` : `
            header, nav, [class~="print:hidden"] { display: none !important; }
        `}
    `
}

// ============================================================================
// Component ย่อย: โหลดหน้าเอกสารจริงของแต่ละโมดูลผ่าน Same-Origin Iframe
// ============================================================================

interface RealDocIframeProps {
    moduleKey: string
    title: string
    badge: string
    src: string
    showToolbar: boolean
    onToggleToolbar: () => void
    onIframeReady: (key: string, iframe: HTMLIFrameElement | null, pageCount: number) => void
}

const DESKTOP_IFRAME_WIDTH = 1060 // ความกว้างระดับ Desktop (>= lg 1024px) ให้เหมือนเปิดหน้าเต็ม

function RealDocIframe({
    moduleKey,
    title,
    badge,
    src,
    showToolbar,
    onToggleToolbar,
    onIframeReady
}: RealDocIframeProps) {
    const containerRef = useRef<HTMLDivElement | null>(null)
    const iframeRef = useRef<HTMLIFrameElement | null>(null)
    const observerCleanupRef = useRef<(() => void) | null>(null)

    const [containerWidth, setContainerWidth] = useState<number>(DESKTOP_IFRAME_WIDTH)
    const [heightPx, setHeightPx] = useState<number>(600)
    const [pageCount, setPageCount] = useState<number>(0)
    const [isFrameLoading, setIsFrameLoading] = useState<boolean>(true)

    // วัดความกว้างกรอบแสดงผลฝั่งขวาเพื่อย่อ/ขยาย Iframe ให้พอดีสายตาโดยไม่บีบ Layout ภายใน
    useEffect(() => {
        const el = containerRef.current
        if (!el) return
        const updateWidth = () => {
            if (el.clientWidth > 0) setContainerWidth(el.clientWidth)
        }
        updateWidth()
        const ro = new ResizeObserver(updateWidth)
        ro.observe(el)
        return () => ro.disconnect()
    }, [])

    const scale = useMemo(() => {
        const usable = Math.max(320, containerWidth - 16)
        return Math.min(1, Number((usable / DESKTOP_IFRAME_WIDTH).toFixed(4)))
    }, [containerWidth])

    const syncIframeDom = useCallback(() => {
        const iframe = iframeRef.current
        if (!iframe) return
        try {
            const doc = iframe.contentDocument
            if (!doc || !doc.body) return
            applyEmbedCssToIframe(doc, showToolbar)
            const sheets = findA4SheetsInDoc(doc)
            setPageCount(sheets.length)
            if (sheets.length > 0) setIsFrameLoading(false)
            const h = Math.max(doc.body.scrollHeight, doc.documentElement?.scrollHeight || 0, 320)
            setHeightPx(h + 24)
            onIframeReady(moduleKey, iframe, sheets.length)
        } catch {
            // ignore transient load states
        }
    }, [moduleKey, onIframeReady, showToolbar])

    useEffect(() => {
        setIsFrameLoading(true)
        setPageCount(0)
        onIframeReady(moduleKey, iframeRef.current, 0)
        return () => {
            if (observerCleanupRef.current) {
                observerCleanupRef.current()
                observerCleanupRef.current = null
            }
        }
    }, [src, moduleKey, onIframeReady])

    useEffect(() => {
        syncIframeDom()
    }, [showToolbar, syncIframeDom])

    const handleLoad = () => {
        const iframe = iframeRef.current
        if (!iframe) return
        if (observerCleanupRef.current) {
            observerCleanupRef.current()
            observerCleanupRef.current = null
        }

        syncIframeDom()

        try {
            const doc = iframe.contentDocument
            if (!doc?.body) return

            const mutObs = new MutationObserver(() => syncIframeDom())
            mutObs.observe(doc.body, { childList: true, subtree: true, attributes: true })

            const resObs = new ResizeObserver(() => syncIframeDom())
            resObs.observe(doc.body)

            const timer = setInterval(syncIframeDom, 600)
            const stopTimer = setTimeout(() => {
                clearInterval(timer)
                setIsFrameLoading(false)
                syncIframeDom()
            }, 6000)

            observerCleanupRef.current = () => {
                mutObs.disconnect()
                resObs.disconnect()
                clearInterval(timer)
                clearTimeout(stopTimer)
            }
        } catch {
            setIsFrameLoading(false)
        }
    }

    const scaledWidth = Math.ceil(DESKTOP_IFRAME_WIDTH * scale)
    const scaledHeight = Math.ceil(heightPx * scale)

    return (
        <div className="bg-[#002B49]/70 border border-teal-500/50 rounded-xl overflow-hidden shadow-xl">
            <div className="bg-[#002B49] px-4 py-2.5 border-b border-teal-500/40 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-teal-800 text-[#98FB98] font-bold">{badge}</span>
                    <span className="font-bold text-white">{title}</span>
                    {isFrameLoading ? (
                        <span className="text-amber-300 flex items-center gap-1">
                            <Loader2 className="w-3.5 h-3.5 animate-spin" /> กำลังโหลดหน้าเอกสารจริง...
                        </span>
                    ) : pageCount > 0 ? (
                        <span className="text-emerald-300 flex items-center gap-1 font-bold">
                            <CheckCircle2 className="w-3.5 h-3.5" /> พร้อมพิมพ์ {pageCount} หน้า A4
                        </span>
                    ) : (
                        <span className="text-amber-300">ยังไม่มีหน้า A4 ที่แสดงผล (ลองกดปุ่มตั้งค่าของหน้านี้)</span>
                    )}
                </div>

                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={onToggleToolbar}
                        className={`px-2.5 py-1 rounded border font-bold flex items-center gap-1 ${
                            showToolbar
                                ? 'bg-amber-600 border-amber-300 text-white'
                                : 'bg-[#0B1528] border-gray-600 text-teal-200 hover:border-teal-400'
                        }`}
                        title="แสดงแถบเครื่องมือเดิมของหน้านี้ เพื่อสลับโหมด ติ๊กเลือกฉบับย่อย หรือแก้วันที่"
                    >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        {showToolbar ? 'ซ่อนแถบตั้งค่าหน้านี้' : 'ตั้งค่า/เลือกฉบับย่อย'}
                    </button>
                    <Link
                        href={src}
                        target="_blank"
                        className="px-2.5 py-1 bg-[#0B1528] hover:bg-teal-900 border border-teal-500/50 rounded text-teal-300 font-bold flex items-center gap-1"
                    >
                        เปิดหน้าเต็ม <ExternalLink className="w-3 h-3" />
                    </Link>
                </div>
            </div>

            <div ref={containerRef} className="bg-[#07101f] p-2 overflow-hidden">
                <div
                    className="mx-auto overflow-hidden"
                    style={{ width: `${scaledWidth}px`, height: `${scaledHeight}px` }}
                >
                    <iframe
                        ref={iframeRef}
                        src={src}
                        onLoad={handleLoad}
                        style={{
                            width: `${DESKTOP_IFRAME_WIDTH}px`,
                            height: `${heightPx}px`,
                            transform: `scale(${scale})`,
                            transformOrigin: 'top left',
                            border: 'none'
                        }}
                        title={title}
                    />
                </div>
            </div>
        </div>
    )
}

// ============================================================================
// Main Page
// ============================================================================

type RealModuleKey = 'plan' |'preview' | 'dossier' | 'inventory'
type CrossCategory = 'ORDERS' | 'INSPECTIONS' | 'VOUCHERS' | 'FINANCE_MEMOS' | 'ASSETS' | 'MATERIALS'

export default function PrintCenterPage() {
    const [isLoading, setIsLoading] = useState(true)
    const [setupError, setSetupError] = useState<string | null>(null)
    const [setup, setSetup] = useState<any>(null)

    const [centerMode, setCenterMode] = useState<'BUNDLE' | 'CROSS'>('BUNDLE')

    // โหมด 1: เลือกชุดโครงการ + หน้าจริงที่จะนำมาเรียงต่อกัน
    const [bundleSearch, setBundleSearch] = useState('')
    const [bundleFiscalYear, setBundleFiscalYear] = useState<string>('ALL')
    const [selectedRequestId, setSelectedRequestId] = useState<string>('')

    const [checkedModules, setCheckedModules] = useState<Record<RealModuleKey, boolean>>({
        plan: true,
        preview: false,
        dossier: false,
        inventory: false
    })
    const [toolbarVisible, setToolbarVisible] = useState<Record<RealModuleKey, boolean>>({
        plan: false,
        preview: false,
        dossier: true,
        inventory: false
    })

    const iframeMapRef = useRef<Record<string, HTMLIFrameElement | null>>({})
    const [pageCounts, setPageCounts] = useState<Record<string, number>>({})
    const printStageRef = useRef<HTMLDivElement | null>(null)

    // โหมด 2: กรองพิมพ์ข้ามโครงการ
    const [crossCategory, setCrossCategory] = useState<CrossCategory>('ORDERS')
    const [crossFiscalYear, setCrossFiscalYear] = useState<string>('ALL')
    const [crossDateFrom, setCrossDateFrom] = useState<string>('')
    const [crossDateTo, setCrossDateTo] = useState<string>('')
    const [crossSearch, setCrossSearch] = useState<string>('')
    const [crossCheckedIds, setCrossCheckedIds] = useState<Record<string, boolean>>({})
    const [assetCrossPrintStyle, setAssetCrossPrintStyle] = useState<'REGISTRY' | 'LABELS'>('REGISTRY')
    const [useThaiNumFont, setUseThaiNumFont] = useState(false)

    const loadSetup = async () => {
        setIsLoading(true)
        const res = await getPrintCenterSetup()
        if (res.success && res.data) {
            setSetup(res.data)
            setSetupError(null)
            const list: ProjectListSummary[] = res.data.projectList || []
            if (list.length > 0 && !selectedRequestId) {
                setSelectedRequestId(list[0].request_id)
            }
        } else {
            setSetupError(res.error || 'ไม่สามารถโหลดข้อมูลศูนย์กลางการสั่งพิมพ์ได้')
        }
        setIsLoading(false)
    }

    useEffect(() => {
        loadSetup()
    }, [])

    const school = setup?.school || null
    const rawSchoolName = String(school?.name || 'โรงเรียน').trim()
    const schoolDisplayName = rawSchoolName.startsWith('โรงเรียน') ? rawSchoolName : `โรงเรียน${rawSchoolName}`
    const projectList: ProjectListSummary[] = setup?.projectList || []

    const fiscalYearOptions = useMemo(() => {
        const ys = new Set<number>()
        projectList.forEach(p => { if (p.fiscal_year) ys.add(p.fiscal_year) })
        return Array.from(ys).sort((a, b) => b - a)
    }, [projectList])

    const filteredProjectList = useMemo(() => {
        const q = bundleSearch.trim().toLowerCase()
        return projectList.filter(p => {
            if (bundleFiscalYear !== 'ALL' && String(p.fiscal_year) !== bundleFiscalYear) return false
            if (!q) return true
            return `${p.activity_name} ${p.activity_code} ${p.project_name} ${p.report_no || ''} ${p.po_no || ''} ${p.requester_name}`
                .toLowerCase()
                .includes(q)
        })
    }, [projectList, bundleSearch, bundleFiscalYear])

    const selectedSummary = useMemo(
        () => projectList.find(p => p.request_id === selectedRequestId) || null,
        [projectList, selectedRequestId]
    )

    // Auto-select โมดูลจริงตามสถานะโครงการที่เลือก
    useEffect(() => {
        if (!selectedSummary) return
        setCheckedModules({
            plan: true,
            preview: Boolean(selectedSummary.has_procurement),
            dossier: Boolean(selectedSummary.has_execution),
            inventory: false
        })
        setPageCounts({})
        iframeMapRef.current = {}
    }, [selectedSummary?.request_id])

    const handleIframeReady = useCallback((key: string, iframe: HTMLIFrameElement | null, count: number) => {
        iframeMapRef.current[key] = iframe
        setPageCounts(prev => (prev[key] === count ? prev : { ...prev, [key]: count }))
    }, [])

    const activeModuleConfigs = useMemo(() => {
        if (!selectedSummary) return []
        const reqId = selectedSummary.request_id
        const list: Array<{
            key: RealModuleKey
            badge: string
            title: string
            src: string
            ready: boolean
            statusText: string
        }> = [
            {
                key: 'plan',
                badge: '1. งานแผนงาน',
                title: 'บันทึกข้อความขออนุญาตดำเนินโครงการ + ประมาณการค่าใช้จ่าย (ฉบับจริง)',
                src: `/smartschool/planning/requests/${reqId}`,
                ready: true,
                statusText: 'พร้อมพิมพ์จากหน้าแผนงาน'
            },
            {
                key: 'preview',
                badge: '2. งานพัสดุ (ชุดที่ 1)',
                title: 'รายงานขอซื้อขอจ้าง + คำสั่งแต่งตั้งคณะกรรมการ (ฉบับจริง)',
                src: `/smartschool/planning/requests/${reqId}/procurement/preview`,
                ready: selectedSummary.has_procurement,
                statusText: selectedSummary.has_procurement
                    ? `พร้อมพิมพ์ • ${selectedSummary.report_no || 'รายงานขอซื้อขอจ้าง'}${selectedSummary.order_no ? ` / คำสั่ง ${selectedSummary.order_no}` : ''}`
                    : 'ยังไม่ได้ตั้งค่าขอซื้อขอจ้าง'
            },
            {
                key: 'dossier',
                badge: '3. งานพัสดุ (ชุดที่ 2)',
                title: 'แฟ้มเอกสารดำเนินการจัดซื้อจัดจ้าง + ตรวจรับพัสดุ + ใบเบิก + แบบติดใบเสร็จ (ฉบับจริง)',
                src: `/smartschool/planning/requests/${reqId}/procurement/dossier`,
                ready: selectedSummary.has_execution,
                statusText: selectedSummary.has_execution
                    ? selectedSummary.inspection_no
                        ? `พร้อมพิมพ์ • ตรวจรับ ${selectedSummary.inspection_no}`
                        : `พร้อมพิมพ์ • PO ${selectedSummary.po_no || '-'}`
                    : selectedSummary.has_procurement
                        ? 'ตั้งค่าพัสดุแล้ว (รอข้อมูลหน้าดำเนินการ 6 เอกสาร)'
                        : 'ยังไม่ได้ตั้งค่าจัดซื้อจัดจ้าง'
            },
            {
                key: 'inventory',
                badge: '4. ควบคุมพัสดุ',
                title: 'บัญชีวัสดุ / ทะเบียนคุมทรัพย์สิน / ป้ายรหัสครุภัณฑ์ (ฉบับจริง)',
                src: `/smartschool/inventory`,
                ready: selectedSummary.has_assets,
                statusText: selectedSummary.has_assets
                    ? `มีทรัพย์สินซิงก์แล้ว ${selectedSummary.asset_count} ชิ้น`
                    : 'เลือกเพิ่มได้หากต้องการพิมพ์บัญชีวัสดุ/ทะเบียน'
            }
        ]
        return list
    }, [selectedSummary])

    const totalBundlePages = useMemo(() => {
        return activeModuleConfigs.reduce((sum, m) => {
            if (!checkedModules[m.key]) return sum
            return sum + (pageCounts[m.key] || 0)
        }, 0)
    }, [activeModuleConfigs, checkedModules, pageCounts])

    // รวมแผ่น A4 จริงจากทุก Iframe ที่เลือก แล้วสั่งพิมพ์ / Save PDF ในคลิกเดียว
    const handleUnifiedBundlePrint = async () => {
        const stage = printStageRef.current
        if (!stage) return

        stage.innerHTML = ''
        const collectedSheets: HTMLElement[] = []
        const extraStyles: string[] = []

        const orderedKeys: RealModuleKey[] = ['plan', 'preview','dossier', 'inventory']
        for (const key of orderedKeys) {
            if (!checkedModules[key]) continue
            const iframe = iframeMapRef.current[key]
            const doc = iframe?.contentDocument
            if (!doc) continue

            // เก็บ <style> เสริม (เช่น styled-jsx) ถ้ามี
            doc.querySelectorAll('style').forEach(st => {
                if (st.id === 'pc-embed-bridge-style') return
                const txt = st.textContent || ''
                if (txt && txt.length < 20000 && !extraStyles.includes(txt)) {
                    extraStyles.push(txt)
                }
            })

            const sheets = findA4SheetsInDoc(doc)
            for (const origSheet of sheets) {
                const clone = origSheet.cloneNode(true) as HTMLElement

                // ซิงก์ค่า input / textarea / select ที่ผู้ใช้กรอกหรือแก้ไขในหน้าจริง
                const origInputs = origSheet.querySelectorAll('input, textarea, select')
                const cloneInputs = clone.querySelectorAll('input, textarea, select')
                origInputs.forEach((origEl, idx) => {
                    const targetEl = cloneInputs[idx]
                    if (!targetEl) return
                    if (origEl instanceof HTMLInputElement && targetEl instanceof HTMLInputElement) {
                        if (origEl.type === 'checkbox' || origEl.type === 'radio') {
                            targetEl.checked = origEl.checked
                            if (origEl.checked) targetEl.setAttribute('checked', 'checked')
                            else targetEl.removeAttribute('checked')
                        } else {
                            targetEl.value = origEl.value
                            targetEl.setAttribute('value', origEl.value)
                        }
                    } else if (origEl instanceof HTMLTextAreaElement && targetEl instanceof HTMLTextAreaElement) {
                        targetEl.value = origEl.value
                        targetEl.textContent = origEl.value
                    } else if (origEl instanceof HTMLSelectElement && targetEl instanceof HTMLSelectElement) {
                        targetEl.selectedIndex = origEl.selectedIndex
                    }
                })

                clone.classList.remove('hidden', 'shadow-2xl', 'mb-8')
                clone.classList.add('block', 'mx-auto', 'print:shadow-none', 'print:mb-0')
                collectedSheets.push(clone)
            }
        }

        if (collectedSheets.length === 0) {
            alert('ยังไม่มีแผ่นเอกสาร A4 ที่พร้อมพิมพ์ กรุณารอให้เอกสารโหลดเสร็จ หรือตรวจดูว่าได้เลือกเอกสารแล้ว')
            return
        }

        if (extraStyles.length > 0) {
            const stNode = document.createElement('style')
            stNode.textContent = extraStyles.join('\n')
            stage.appendChild(stNode)
        }

        // บังคับตัดขึ้นหน้าใหม่ทุกแผ่น ยกเว้นแผ่นสุดท้ายเพื่อไม่ให้เกิดหน้าว่างท้ายเล่ม
        collectedSheets.forEach((sheet, idx) => {
            const isLast = idx === collectedSheets.length - 1
            sheet.style.breakAfter = isLast ? 'auto' : 'page'
            sheet.style.pageBreakAfter = isLast ? 'auto' : 'always'
            stage.appendChild(sheet)
        })

        const prevTitle = document.title
        if (selectedSummary) {
            const safeName = selectedSummary.activity_name.replace(/[\\/:*?"<>|]/g, '').slice(0, 60)
            document.title = `ชุดเอกสาร_${safeName}_${selectedSummary.fiscal_year}`
        }

        try {
            if (typeof document !== 'undefined' && (document as any).fonts?.ready) {
                await (document as any).fonts.ready
            }
        } catch {
            // ignore
        }

        const cleanup = () => {
            document.title = prevTitle
            if (printStageRef.current) printStageRef.current.innerHTML = ''
            window.removeEventListener('afterprint', cleanup)
        }
        window.addEventListener('afterprint', cleanup)
        window.print()
        setTimeout(cleanup, 3500)
    }

    // โหมด 2: ข้อมูลข้ามโครงการ
    const crossRows = useMemo(() => {
        const cm = setup?.crossModule || {}
        let raw: any[] = []
        if (crossCategory === 'ORDERS') {
            raw = (cm.orders || []).map((o: any) => ({
                id: o.id,
                date: o.order_date || '',
                fiscal_year: Number(o.fiscal_year || 0),
                code: o.full_order_no || '-',
                title: o.subject || '-',
                sub: `${o.subdepartment_name || ''} • ผู้รับผิดชอบ: ${o.owner_name || '-'}`,
                amount: null,
                raw: o
            }))
        } else if (crossCategory === 'INSPECTIONS') {
            raw = (cm.inspections || []).map((ins: any) => ({
                id: ins.id,
                date: ins.inspection_date || '',
                fiscal_year: Number(ins.fiscal_year || 0),
                code: ins.inspection_no || '-',
                title: ins.activity_name || '-',
                sub: `PO: ${ins.po_no}${ins.requisition_no ? ` • ใบเบิก: ${ins.requisition_no}` : ''}`,
                amount: Number(ins.net_amount || 0),
                raw: ins
            }))
        } else if (crossCategory === 'VOUCHERS') {
            raw = (cm.vouchers || []).map((v: any) => ({
                id: v.id,
                date: v.voucher_date || '',
                fiscal_year: Number(v.fiscal_year || 0),
                code: `ฎีกา ${v.voucher_no}`,
                title: v.description || v.expense_category || '-',
                sub: `จ่ายให้: ${v.payee_name || '-'} • ใบสำคัญ: ${v.payment_doc_no || '-'} • ${v.fund_type || ''}`,
                amount: Number(v.amount || 0),
                raw: v
            }))
        } else if (crossCategory === 'FINANCE_MEMOS') {
            raw = (cm.financeMemos || []).map((m: any) => ({
                id: m.id,
                date: m.memo_date || '',
                fiscal_year: Number(m.fiscal_year || 0),
                code: m.memo_no || m.memo_type,
                title: m.subject || '-',
                sub: `ประเภท: ${m.memo_type} • สถานะ: ${m.status === 'POSTED' ? 'ลงบัญชีแล้ว' : 'ร่าง'}`,
                amount: Number(m.total_amount || 0),
                raw: m
            }))
        } else if (crossCategory === 'ASSETS') {
            raw = (cm.fixedAssets || []).map((a: any) => ({
                id: a.id,
                date: a.acquired_date || '',
                fiscal_year: Number(a.fiscal_year || 0),
                code: a.asset_code,
                title: a.asset_name,
                sub: `${a.asset_class === 'DURABLE' ? 'วัสดุคงทน' : 'ครุภัณฑ์'} • ${a.location || 'ไม่ระบุสถานที่'} • ${a.custodian_name || '-'}`,
                amount: Number(a.unit_price || 0),
                raw: a
            }))
        } else if (crossCategory === 'MATERIALS') {
            raw = (cm.materialItems || []).map((m: any) => ({
                id: m.id,
                date: '',
                fiscal_year: 0,
                code: m.material_code,
                title: m.material_name,
                sub: `${m.category_group || 'วัสดุ'} • คงเหลือ ${fmtQty(m.current_balance)} ${m.unit}`,
                amount: Number(m.current_balance || 0),
                raw: m
            }))
        }

        const q = crossSearch.trim().toLowerCase()
        return raw.filter(r => {
            if (crossFiscalYear !== 'ALL' && r.fiscal_year && String(r.fiscal_year) !== crossFiscalYear) return false
            if (crossDateFrom && r.date && r.date < crossDateFrom) return false
            if (crossDateTo && r.date && r.date > crossDateTo) return false
            if (!q) return true
            return `${r.code} ${r.title} ${r.sub}`.toLowerCase().includes(q)
        })
    }, [setup, crossCategory, crossFiscalYear, crossDateFrom, crossDateTo, crossSearch])

    useEffect(() => {
        const init: Record<string, boolean> = {}
        crossRows.forEach(r => { init[r.id] = true })
        setCrossCheckedIds(init)
    }, [crossCategory, crossRows.length])

    const selectedCrossRows = useMemo(
        () => crossRows.filter(r => crossCheckedIds[r.id]),
        [crossRows, crossCheckedIds]
    )

    const handleCrossPrint = async () => {
        const prevTitle = document.title
        document.title = `ทะเบียนคุม_${crossCategory}`
        try {
            if (typeof document !== 'undefined' && (document as any).fonts?.ready) {
                await (document as any).fonts.ready
            }
        } catch {
            // ignore
        }
        const restore = () => {
            document.title = prevTitle
            window.removeEventListener('afterprint', restore)
        }
        window.addEventListener('afterprint', restore)
        window.print()
        setTimeout(() => { document.title = prevTitle }, 3000)
    }

    const docFont = useThaiNumFont
        ? "'TH Sarabun IT๙', 'TH SarabunIT๙', 'THSarabunIT9', 'TH SarabunPSK', serif"
        : "'TH SarabunPSK', 'TH Sarabun New', serif"

    if (isLoading) {
        return (
            <div className="min-h-screen bg-[#0B1528] text-teal-300 flex items-center justify-center font-bold">
                กำลังโหลดศูนย์กลางการสั่งพิมพ์เอกสารฉบับจริง...
            </div>
        )
    }

    return (
        <div className="min-h-screen bg-[#0B1528] text-white p-4 md:p-6 print:bg-white print:text-black print:p-0">
            {/* ================= แผงควบคุมหน้าจอ (ซ่อนตอนพิมพ์) ================= */}
            <div className="max-w-[1520px] mx-auto space-y-4 print:hidden">
                {/* HEADER */}
                <div className="bg-[#002B49] border border-teal-500/60 rounded-xl p-5 flex flex-wrap justify-between items-center gap-3 shadow-xl">
                    <div>
                        <Link href="/smartschool" className="text-xs text-teal-300 hover:underline flex items-center gap-1 mb-1">
                            <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้าหลัก SmartSchool
                        </Link>
                        <h1 className="text-xl font-bold text-[#98FB98] flex items-center gap-2">
                            <Printer className="w-5 h-5" /> ศูนย์กลางการสั่งพิมพ์เอกสาร &amp; PDF (ดึงหน้าเอกสารจริงจากระบบ)
                        </h1>
                        <p className="text-xs text-gray-300 mt-0.5">
                            ดึงหน้าเอกสาร A4 ตัวจริงจากงานแผนงาน งานพัสดุ และควบคุมพัสดุมาเรียงต่อกันเหมือนรวมไฟล์ PDF เพื่อพิมพ์หรือบันทึกในคลิกเดียว
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                        <button
                            type="button"
                            onClick={loadSetup}
                            className="px-3 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg font-bold flex items-center gap-1"
                        >
                            <RefreshCw className="w-3.5 h-3.5" /> รีเฟรชข้อมูล
                        </button>
                        {centerMode === 'BUNDLE' ? (
                            <button
                                type="button"
                                disabled={totalBundlePages === 0}
                                onClick={handleUnifiedBundlePrint}
                                className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded-lg font-bold flex items-center gap-1.5 shadow-lg disabled:opacity-50"
                            >
                                <Printer className="w-4 h-4" />
                                รวมพิมพ์ / บันทึก PDF ทั้งชุด ({totalBundlePages} หน้า)
                            </button>
                        ) : (
                            <button
                                type="button"
                                disabled={selectedCrossRows.length === 0}
                                onClick={handleCrossPrint}
                                className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded-lg font-bold flex items-center gap-1.5 shadow-lg disabled:opacity-50"
                            >
                                <Printer className="w-4 h-4" />
                                พิมพ์ทะเบียน / PDF ({selectedCrossRows.length} รายการ)
                            </button>
                        )}
                    </div>
                </div>

                {setupError && (
                    <div className="bg-red-950/70 border border-red-500 rounded-xl px-4 py-3 text-xs text-red-200 font-bold">
                        เกิดข้อผิดพลาด: {setupError}
                    </div>
                )}

                {/* แถบสลับโหมด */}
                <div className="bg-[#002B49] border border-teal-500/40 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex flex-wrap gap-2">
                        <button
                            type="button"
                            onClick={() => setCenterMode('BUNDLE')}
                            className={`px-4 py-2 rounded-lg font-bold border flex items-center gap-1.5 ${
                                centerMode === 'BUNDLE'
                                    ? 'bg-[#008080] border-[#98FB98] text-white shadow'
                                    : 'bg-[#0B1528] border-gray-600 text-gray-300'
                            }`}
                        >
                            <FolderKanban className="w-4 h-4" /> 1. ชุดเอกสารตามโครงการ (ดึงหน้าจริงต่อกัน)
                        </button>
                        <button
                            type="button"
                            onClick={() => setCenterMode('CROSS')}
                            className={`px-4 py-2 rounded-lg font-bold border flex items-center gap-1.5 ${
                                centerMode === 'CROSS'
                                    ? 'bg-sky-700 border-sky-300 text-white shadow'
                                    : 'bg-[#0B1528] border-gray-600 text-gray-300'
                            }`}
                        >
                            <Filter className="w-4 h-4" /> 2. กรองพิมพ์ทะเบียนคุมข้ามโครงการ
                        </button>
                    </div>

                    {centerMode === 'BUNDLE' ? (
                        <div className="text-[11px] text-amber-200">
                            * กดปุ่ม <strong>&quot;ตั้งค่า/เลือกฉบับย่อย&quot;</strong> บนหัวเอกสารแต่ละส่วน เพื่อเลือกโหมด/วันที่ลงนาม/ติ๊กเฉพาะฉบับที่ต้องการ ก่อนกดรวมพิมพ์ทั้งชุด
                        </div>
                    ) : (
                        <button
                            type="button"
                            onClick={() => setUseThaiNumFont(p => !p)}
                            className={`px-3 py-1.5 rounded-lg font-bold border ${useThaiNumFont ? 'bg-amber-600 border-amber-300' : 'bg-[#0B1528] border-teal-500/50 text-teal-300'}`}
                        >
                            {useThaiNumFont ? 'เลขไทย' : 'เลขอารบิก'}
                        </button>
                    )}
                </div>

                {/* ========================================================= */}
                {/* === โหมด 1: ซ้าย (เลือกโครงการ + โมดูล) / ขวา (พรีวิวหน้าจริง) === */}
                {/* ========================================================= */}
                {centerMode === 'BUNDLE' && (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs items-start">
                        {/* ฝั่งซ้าย (4 คอลัมน์): ตรึงตามหน้าจอ + จำกัดความสูงไม่ให้ล้นจอล่าง + เลื่อนดูได้ครบเสมอ */}
                        <div className="lg:col-span-4 space-y-4 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-7.5rem)] lg:overflow-y-auto lg:pr-1.5 pb-4">
                            <div className="bg-[#002B49] border border-teal-500/50 rounded-xl p-4 space-y-3">
                                <div className="font-bold text-sm text-[#98FB98]">
                                    1. เลือกกิจกรรม / คำขอ ({filteredProjectList.length})
                                </div>
                                <div className="flex gap-2">
                                    <div className="relative flex-1">
                                        <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-2.5" />
                                        <input
                                            type="text"
                                            value={bundleSearch}
                                            onChange={e => setBundleSearch(e.target.value)}
                                            placeholder="ค้นหาชื่อกิจกรรม, รหัส, PO..."
                                            className="w-full bg-[#0B1528] border border-gray-600 rounded-lg pl-8 pr-2.5 py-1.5 text-white"
                                        />
                                    </div>
                                    <select
                                        value={bundleFiscalYear}
                                        onChange={e => setBundleFiscalYear(e.target.value)}
                                        className="bg-[#0B1528] border border-gray-600 rounded-lg px-2 py-1.5 text-amber-200 font-bold"
                                    >
                                        <option value="ALL">ทุกปีงบฯ</option>
                                        {fiscalYearOptions.map(y => (
                                            <option key={y} value={String(y)}>ปี {y}</option>
                                        ))}
                                    </select>
                                </div>

                                <div
                                    className={`space-y-1.5 overflow-y-auto pr-1 ${
                                        selectedSummary ? 'max-h-[240px]' : 'max-h-[360px]'
                                    }`}
                                >
                                    {filteredProjectList.length === 0 ? (
                                        <div className="text-center text-gray-400 py-8">ไม่พบรายการขออนุมัติกิจกรรม</div>
                                    ) : (
                                        filteredProjectList.map(p => {
                                            const active = p.request_id === selectedRequestId
                                            return (
                                                <div
                                                    key={p.request_id}
                                                    onClick={() => setSelectedRequestId(p.request_id)}
                                                    className={`p-2.5 rounded-lg border cursor-pointer transition space-y-1 ${
                                                        active
                                                            ? 'bg-teal-950/80 border-[#98FB98]'
                                                            : 'bg-[#0B1528] border-gray-700 hover:border-teal-500/60'
                                                    }`}
                                                >
                                                    <div className="flex justify-between items-start gap-2">
                                                        <div className="font-bold text-white leading-snug">
                                                            {p.activity_code ? `[${p.activity_code}] ` : ''}{p.activity_name}
                                                        </div>
                                                        <span className="font-mono font-bold text-[#98FB98] whitespace-nowrap">
                                                            {fmtAmt(p.requested_budget)} ฿
                                                        </span>
                                                    </div>
                                                    <div className="flex flex-wrap gap-1">
                                                        <span className="px-1.5 py-0.5 rounded bg-sky-900/70 text-sky-200 text-[10px]">แผนงาน</span>
                                                        {p.has_procurement && (
                                                            <span className="px-1.5 py-0.5 rounded bg-teal-900/70 text-teal-200 text-[10px]">
                                                                {p.is_wor_119 ? 'พัสดุ ว 119' : 'จัดซื้อจัดจ้าง'}
                                                            </span>
                                                        )}
                                                        {p.inspection_no && (
                                                            <span className="px-1.5 py-0.5 rounded bg-emerald-900/70 text-emerald-200 text-[10px]">
                                                                ตรวจรับ {p.inspection_no}
                                                            </span>
                                                        )}
                                                        {p.has_assets && (
                                                            <span className="px-1.5 py-0.5 rounded bg-amber-900/70 text-amber-200 text-[10px]">
                                                                ครุภัณฑ์ {p.asset_count}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            )
                                        })
                                    )}
                                </div>
                            </div>

                            {/* เลือกเอกสารจริงที่จะดึงมาเรียงต่อกัน */}
                            {selectedSummary && (
                                <div className="bg-[#002B49] border border-teal-500/50 rounded-xl p-4 space-y-2.5">
                                    <div className="font-bold text-sm text-[#98FB98]">
                                        2. หน้าเอกสารจริงที่จะนำมาเรียงต่อกัน
                                    </div>
                                    <div className="space-y-2">
                                        {activeModuleConfigs.map(m => {
                                            const checked = checkedModules[m.key]
                                            const count = pageCounts[m.key] || 0
                                            return (
                                                <label
                                                    key={m.key}
                                                    className={`block p-2.5 rounded-lg border cursor-pointer transition space-y-1 ${
                                                        checked
                                                            ? 'bg-teal-950/70 border-[#98FB98]/70'
                                                            : 'bg-[#0B1528] border-gray-700 hover:border-teal-500/40'
                                                    }`}
                                                >
                                                    <div className="flex items-start gap-2">
                                                        <input
                                                            type="checkbox"
                                                            checked={checked}
                                                            onChange={e =>
                                                                setCheckedModules(p => ({ ...p, [m.key]: e.target.checked }))
                                                            }
                                                            className="accent-teal-400 w-4 h-4 mt-0.5 shrink-0"
                                                        />
                                                        <div className="min-w-0 flex-1">
                                                            <div className="flex justify-between items-center gap-1">
                                                                <span className="text-teal-300 font-bold">{m.badge}</span>
                                                                {checked && count > 0 && (
                                                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-900 text-emerald-200 font-bold">
                                                                        {count} หน้า
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <div className="font-bold text-white leading-snug">{m.title}</div>
                                                            <div className={`text-[11px] ${m.ready ? 'text-[#98FB98]' : 'text-amber-300'}`}>
                                                                {m.statusText}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </label>
                                            )
                                        })}
                                    </div>

                                    <button
                                        type="button"
                                        disabled={totalBundlePages === 0}
                                        onClick={handleUnifiedBundlePrint}
                                        className="w-full py-2.5 bg-blue-600 hover:bg-blue-500 rounded-lg font-bold flex items-center justify-center gap-1.5 shadow disabled:opacity-50"
                                    >
                                        <Printer className="w-4 h-4" />
                                        รวมพิมพ์ / บันทึก PDF ({totalBundlePages} หน้า)
                                    </button>
                                </div>
                            )}
                        </div>

                        {/* ฝั่งขวา (8 คอลัมน์): เรียงหน้าเอกสารจริงจากแต่ละระบบต่อกัน */}
                        <div className="lg:col-span-8 space-y-5">
                            {!selectedSummary ? (
                                <div className="bg-[#002B49] border border-gray-700 rounded-xl p-10 text-center text-gray-400">
                                    กรุณาเลือกกิจกรรมทางด้านซ้ายเพื่อแสดงเอกสารจริง
                                </div>
                            ) : activeModuleConfigs.every(m => !checkedModules[m.key]) ? (
                                <div className="bg-[#002B49] border border-amber-500/60 rounded-xl p-8 text-center text-amber-200">
                                    <AlertCircle className="w-6 h-6 mx-auto mb-2" />
                                    กรุณาติ๊กเลือกอย่างน้อย 1 ส่วนเอกสารทางด้านซ้าย
                                </div>
                            ) : (
                                activeModuleConfigs
                                    .filter(m => checkedModules[m.key])
                                    .map(m => (
                                        <RealDocIframe
                                            key={`${selectedSummary.request_id}-${m.key}`}
                                            moduleKey={m.key}
                                            badge={m.badge}
                                            title={m.title}
                                            src={m.src}
                                            showToolbar={toolbarVisible[m.key]}
                                            onToggleToolbar={() =>
                                                setToolbarVisible(p => ({ ...p, [m.key]: !p[m.key] }))
                                            }
                                            onIframeReady={handleIframeReady}
                                        />
                                    ))
                            )}
                        </div>
                    </div>
                )}

                {/* ========================================================= */}
                {/* === โหมด 2: กรองพิมพ์ทะเบียนคุมข้ามโครงการ === */}
                {/* ========================================================= */}
                {centerMode === 'CROSS' && (
                    <div className="bg-[#002B49] border border-sky-500/50 rounded-xl p-4 space-y-3 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sky-300 font-bold">หมวดเอกสาร:</span>
                            {[
                                { key: 'ORDERS', label: '1. คำสั่งโรงเรียน' },
                                { key: 'INSPECTIONS', label: '2. ใบตรวจรับพัสดุ' },
                                { key: 'VOUCHERS', label: '3. ฎีกา / ใบสำคัญจ่าย' },
                                { key: 'FINANCE_MEMOS', label: '4. บันทึกการเงิน (จ่าย/นำส่ง)' },
                                { key: 'ASSETS', label: '5. ครุภัณฑ์ / วัสดุคงทน' },
                                { key: 'MATERIALS', label: '6. บัญชีวัสดุคงเหลือ' }
                            ].map(tab => (
                                <button
                                    key={tab.key}
                                    type="button"
                                    onClick={() => setCrossCategory(tab.key as CrossCategory)}
                                    className={`px-3 py-1.5 rounded-lg border font-bold ${
                                        crossCategory === tab.key
                                            ? 'bg-sky-600 border-sky-300 text-white'
                                            : 'bg-[#0B1528] border-gray-600 text-gray-300'
                                    }`}
                                >
                                    {tab.label}
                                </button>
                            ))}

                            {crossCategory === 'ASSETS' && (
                                <div className="ml-auto flex rounded-lg overflow-hidden border border-amber-500/60">
                                    <button type="button" onClick={() => setAssetCrossPrintStyle('REGISTRY')} className={`px-2.5 py-1 font-bold ${assetCrossPrintStyle === 'REGISTRY' ? 'bg-amber-600 text-white' : 'bg-[#0B1528] text-gray-300'}`}>
                                        พิมพ์แบบทะเบียนคุม
                                    </button>
                                    <button type="button" onClick={() => setAssetCrossPrintStyle('LABELS')} className={`px-2.5 py-1 font-bold ${assetCrossPrintStyle === 'LABELS' ? 'bg-amber-600 text-white' : 'bg-[#0B1528] text-gray-300'}`}>
                                        พิมพ์ป้ายรหัสติดพัสดุ
                                    </button>
                                </div>
                            )}
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-5 gap-2.5 bg-[#0B1528] p-3 rounded-lg border border-gray-700">
                            <div className="md:col-span-2 relative">
                                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-2.5" />
                                <input
                                    type="text"
                                    value={crossSearch}
                                    onChange={e => setCrossSearch(e.target.value)}
                                    placeholder="ค้นหาเลขที่, ชื่อเรื่อง, ผู้รับเงิน, รหัส..."
                                    className="w-full bg-[#002B49] border border-gray-600 rounded pl-8 pr-2.5 py-1.5 text-white"
                                />
                            </div>
                            <select
                                value={crossFiscalYear}
                                onChange={e => setCrossFiscalYear(e.target.value)}
                                className="bg-[#002B49] border border-gray-600 rounded px-2 py-1.5 text-amber-200 font-bold"
                            >
                                <option value="ALL">ทุกปีงบประมาณ</option>
                                {fiscalYearOptions.map(y => <option key={y} value={String(y)}>ปีงบฯ {y}</option>)}
                            </select>
                            <input type="date" value={crossDateFrom} onChange={e => setCrossDateFrom(e.target.value)} className="bg-[#002B49] border border-gray-600 rounded px-2 py-1.5 text-white" />
                            <input type="date" value={crossDateTo} onChange={e => setCrossDateTo(e.target.value)} className="bg-[#002B49] border border-gray-600 rounded px-2 py-1.5 text-white" />
                        </div>

                        <div className="flex justify-between items-center">
                            <div className="text-gray-300">
                                พบ <strong>{crossRows.length}</strong> รายการ • เลือกพิมพ์ <strong>{selectedCrossRows.length}</strong> รายการ
                            </div>
                            <div className="flex gap-2">
                                <button
                                    type="button"
                                    onClick={() => {
                                        const next: Record<string, boolean> = {}
                                        crossRows.forEach(r => { next[r.id] = true })
                                        setCrossCheckedIds(next)
                                    }}
                                    className="px-2.5 py-1 bg-teal-800 hover:bg-teal-700 rounded font-bold"
                                >
                                    เลือกทั้งหมด
                                </button>
                                <button type="button" onClick={() => setCrossCheckedIds({})} className="px-2.5 py-1 bg-gray-700 hover:bg-gray-600 rounded font-bold">
                                    ยกเลิกทั้งหมด
                                </button>
                            </div>
                        </div>

                        <div className="max-h-72 overflow-y-auto bg-[#0B1528] border border-gray-700 rounded-lg divide-y divide-gray-800">
                            {crossRows.length === 0 ? (
                                <div className="p-8 text-center text-gray-400">ไม่พบข้อมูลตามเงื่อนไขที่กรอง</div>
                            ) : (
                                crossRows.map(r => (
                                    <label key={r.id} className="flex items-center gap-3 px-3 py-2 cursor-pointer hover:bg-[#002B49]/60">
                                        <input
                                            type="checkbox"
                                            checked={Boolean(crossCheckedIds[r.id])}
                                            onChange={e => setCrossCheckedIds(p => ({ ...p, [r.id]: e.target.checked }))}
                                            className="accent-sky-400 w-4 h-4 shrink-0"
                                        />
                                        <span className="w-24 font-mono text-sky-300 shrink-0 truncate">{r.code}</span>
                                        <span className="w-24 text-gray-400 shrink-0">{r.date ? toThaiShortDate(r.date) : '-'}</span>
                                        <div className="flex-1 min-w-0">
                                            <div className="font-bold text-white truncate">{r.title}</div>
                                            <div className="text-[11px] text-gray-400 truncate">{r.sub}</div>
                                        </div>
                                        {r.amount !== null && (
                                            <span className="font-mono font-bold text-[#98FB98] whitespace-nowrap">
                                                {crossCategory === 'MATERIALS' ? fmtQty(r.amount) : `${fmtAmt(r.amount)} ฿`}
                                            </span>
                                        )}
                                    </label>
                                ))
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* ===================================================================== */}
            {/* === เวทีรวมพิมพ์จริง (Hidden on screen, Visible on Print สำหรับโหมด 1) === */}
            {/* ===================================================================== */}
            <div ref={printStageRef} className={centerMode === 'BUNDLE' ? 'hidden print:block' : 'hidden'} />

            {/* ===================================================================== */}
            {/* === พรีวิวและสั่งพิมพ์โหมด 2 (ทะเบียนคุมข้ามโครงการ) === */}
            {/* ===================================================================== */}
            {centerMode === 'CROSS' && (
                <div
                    className="bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto mt-6 print:mt-0 print:shadow-none"
                    style={{ fontFamily: docFont, padding: '18mm 14mm', fontSize: '13.5pt', lineHeight: 1.22 }}
                >
                    {selectedCrossRows.length === 0 ? (
                        <div className="py-20 text-center text-gray-500">
                            กรุณาติ๊กเลือกรายการในตารางด้านบนอย่างน้อย 1 รายการเพื่อแสดงพรีวิวและสั่งพิมพ์
                        </div>
                    ) : crossCategory === 'ASSETS' && assetCrossPrintStyle === 'LABELS' ? (
                        <>
                            <div className="text-center font-bold text-[17pt] mb-3">ป้ายรหัสครุภัณฑ์ / วัสดุคงทนถาวร — {schoolDisplayName}</div>
                            <div className="grid grid-cols-2 gap-3">
                                {selectedCrossRows.map(r => {
                                    const a = r.raw
                                    return (
                                        <div key={r.id} className="border-2 border-black p-2.5 break-inside-avoid">
                                            <div className="font-bold border-b border-black pb-0.5 mb-1 flex justify-between">
                                                <span>{schoolDisplayName}</span>
                                                <span>{a.asset_class === 'DURABLE' ? 'วัสดุคงทน' : 'ครุภัณฑ์'}</span>
                                            </div>
                                            <div className="font-bold text-[15pt]">รหัส: {a.asset_code}</div>
                                            <div>รายการ: {a.asset_name}</div>
                                            <div>ได้มา: {toThaiShortDate(a.acquired_date)} • {fmtAmt(a.unit_price)} บ.</div>
                                            <div>ที่ตั้ง: {a.location || '-'} ({a.custodian_name || '-'})</div>
                                        </div>
                                    )
                                })}
                            </div>
                        </>
                    ) : (
                        <>
                            <div className="text-center font-bold text-[18pt] mb-1">
                                {crossCategory === 'ORDERS' && 'ทะเบียนคุมคำสั่งโรงเรียน (จัดซื้อจัดจ้าง/ตรวจรับ)'}
                                {crossCategory === 'INSPECTIONS' && 'ทะเบียนสรุปผลการตรวจรับพัสดุ'}
                                {crossCategory === 'VOUCHERS' && 'ทะเบียนคุมฎีกาและใบสำคัญจ่ายเงิน'}
                                {crossCategory === 'FINANCE_MEMOS' && 'ทะเบียนสรุปบันทึกขออนุมัติจ่าย/นำส่งเงิน'}
                                {crossCategory === 'ASSETS' && 'ทะเบียนคุมทรัพย์สิน (ครุภัณฑ์และวัสดุคงทนถาวร)'}
                                {crossCategory === 'MATERIALS' && 'รายงานยอดคงเหลือบัญชีวัสดุ'}
                            </div>
                            <div className="text-center mb-3">
                                {schoolDisplayName} • จำนวน {selectedCrossRows.length} รายการ
                                {crossDateFrom || crossDateTo ? ` (${toThaiShortDate(crossDateFrom)} - ${toThaiShortDate(crossDateTo)})` : ''}
                            </div>

                            <table className="w-full border-collapse border border-black text-[12pt]">
                                <thead>
                                    <tr className="bg-gray-100 text-center font-bold">
                                        <th className="border border-black py-1 px-1 w-[34px]">ที่</th>
                                        <th className="border border-black py-1 px-1.5 w-[95px]">เลขที่ / รหัส</th>
                                        <th className="border border-black py-1 px-1 w-[75px]">วันที่</th>
                                        <th className="border border-black py-1 px-2">เรื่อง / รายการ</th>
                                        <th className="border border-black py-1 px-2 w-[170px]">รายละเอียดเพิ่มเติม</th>
                                        {crossCategory !== 'ORDERS' && (
                                            <th className="border border-black py-1 px-1.5 w-[85px]">
                                                {crossCategory === 'MATERIALS' ? 'คงเหลือ' : 'จำนวนเงิน (บาท)'}
                                            </th>
                                        )}
                                    </tr>
                                </thead>
                                <tbody>
                                    {selectedCrossRows.map((r, idx) => (
                                        <tr key={r.id}>
                                            <td className="border border-black py-1 px-1 text-center">{idx + 1}</td>
                                            <td className="border border-black py-1 px-1.5 text-center font-bold whitespace-nowrap">{r.code}</td>
                                            <td className="border border-black py-1 px-1 text-center whitespace-nowrap">{r.date ? toThaiShortDate(r.date) : '-'}</td>
                                            <td className="border border-black py-1 px-2">{r.title}</td>
                                            <td className="border border-black py-1 px-2 text-[11pt]">{r.sub}</td>
                                            {crossCategory !== 'ORDERS' && (
                                                <td className="border border-black py-1 px-1.5 text-right whitespace-nowrap">
                                                    {crossCategory === 'MATERIALS' ? fmtQty(r.amount) : fmtAmt(r.amount)}
                                                </td>
                                            )}
                                        </tr>
                                    ))}
                                    {crossCategory !== 'ORDERS' && crossCategory !== 'MATERIALS' && (
                                        <tr className="font-bold bg-gray-50">
                                            <td colSpan={5} className="border border-black py-1 px-2 text-right">
                                                รวมทั้งสิ้น ({toThaiBahtText(selectedCrossRows.reduce((s, r) => s + Number(r.amount || 0), 0))})
                                            </td>
                                            <td className="border border-black py-1 px-1.5 text-right whitespace-nowrap">
                                                {fmtAmt(selectedCrossRows.reduce((s, r) => s + Number(r.amount || 0), 0))}
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </>
                    )}
                </div>
            )}

            <style jsx global>{`
                @media print {
                    @page { margin: 0; size: A4 portrait; }
                    body { background: white !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                }
            `}</style>
        </div>
    )
}