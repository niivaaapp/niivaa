'use client'

import { useEffect, useRef, useState } from 'react'
import { QRCodeCanvas } from 'qrcode.react'
import {
    getOrCreateMediaShareLink,
    updateMediaShareSettings,
    type TargetAudience
} from './eval-actions'

export interface MediaShareTarget {
    id: string
    title: string
    subject_name?: string
    grade_level?: string
    media_type?: string
    media_url?: string
    creator_name?: string
    creator_emp_code?: string
}

export default function MediaShareEvalModal({
    media,
    onClose
}: {
    media: MediaShareTarget | null
    onClose: () => void
}) {
    const [loading, setLoading] = useState(false)
    const [shareLink, setShareLink] = useState<any>(null)
    const [evaluations, setEvaluations] = useState<any[]>([])
    const [copied, setCopied] = useState(false)
    const [tab, setTab] = useState<'SHARE' | 'RESULTS'>('SHARE')
    const qrWrapRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        if (!media) return
        setLoading(true)
        getOrCreateMediaShareLink({
            media_id: media.id,
            media_title: media.title,
            subject_name: media.subject_name,
            grade_level: media.grade_level,
            media_type: media.media_type,
            media_url: media.media_url,
            creator_name: media.creator_name,
            creator_emp_code: media.creator_emp_code
        }).then(res => {
            setLoading(false)
            if (res.success && res.data) {
                setShareLink(res.data.shareLink)
                setEvaluations(res.data.evaluations)
            }
        })
    }, [media])

    if (!media) return null

    const shareUrl =
        typeof window !== 'undefined' && shareLink?.share_token
            ? `${window.location.origin}/eval/media/${shareLink.share_token}`
            : ''

    const handleCopyLink = async () => {
        if (!shareUrl) return
        await navigator.clipboard.writeText(shareUrl)
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
    }

    const handleDownloadQrPng = () => {
        const canvas = qrWrapRef.current?.querySelector('canvas')
        if (!canvas) return
        const pngUrl = canvas.toDataURL('image/png')
        const a = document.createElement('a')
        a.href = pngUrl
        a.download = `QR-ประเมินสื่อ-${media.title.slice(0, 30)}.png`
        a.click()
    }

    const handleToggleActive = async () => {
        if (!shareLink) return
        const res = await updateMediaShareSettings({
            shareLinkId: shareLink.id,
            is_active: !shareLink.is_active
        })
        if (res.success && res.shareLink) setShareLink(res.shareLink)
    }

    const handleAudienceChange = async (audience: TargetAudience) => {
        if (!shareLink) return
        const res = await updateMediaShareSettings({
            shareLinkId: shareLink.id,
            target_audience: audience
        })
        if (res.success && res.shareLink) setShareLink(res.shareLink)
    }

    const studentEvals = evaluations.filter(e => e.evaluator_role === 'STUDENT')
    const teacherEvals = evaluations.filter(e => e.evaluator_role === 'TEACHER')

    const calcAvg = (list: any[]) =>
        list.length === 0
            ? '0.00'
            : (list.reduce((s, x) => s + Number(x.avg_score || 0), 0) / list.length).toFixed(2)

    return (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="max-w-2xl w-full rounded-2xl border border-teal-500/40 bg-slate-900 text-white shadow-2xl overflow-hidden">
                {/* Modal Header */}
                <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
                    <div>
                        <h2 className="text-base font-bold text-white">แชร์ QR Code & ผลประเมินสื่อ</h2>
                        <p className="text-xs text-teal-300 line-clamp-1">{media.title}</p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-sm"
                    >
                        ✕
                    </button>
                </div>

                {/* Tabs */}
                <div className="grid grid-cols-2 border-b border-slate-800 bg-slate-950/50">
                    <button
                        type="button"
                        onClick={() => setTab('SHARE')}
                        className={`py-2.5 text-sm font-semibold border-b-2 transition ${
                            tab === 'SHARE'
                                ? 'border-emerald-400 text-emerald-300'
                                : 'border-transparent text-slate-400 hover:text-slate-200'
                        }`}
                    >
                        QR Code & ลิงก์แชร์
                    </button>
                    <button
                        type="button"
                        onClick={() => setTab('RESULTS')}
                        className={`py-2.5 text-sm font-semibold border-b-2 transition ${
                            tab === 'RESULTS'
                                ? 'border-amber-400 text-amber-300'
                                : 'border-transparent text-slate-400 hover:text-slate-200'
                        }`}
                    >
                        สรุปผลประเมิน ({evaluations.length})
                    </button>
                </div>

                <div className="p-5 max-h-[78vh] overflow-y-auto">
                    {loading ? (
                        <div className="py-12 text-center text-sm text-slate-400">กำลังโหลดข้อมูล...</div>
                    ) : tab === 'SHARE' && shareLink ? (
                        <div className="space-y-5">
                            <div className="flex flex-col sm:flex-row items-center gap-5 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                                <div ref={qrWrapRef} className="bg-white p-3 rounded-xl shrink-0">
                                    <QRCodeCanvas value={shareUrl} size={168} level="M" includeMargin />
                                </div>
                                <div className="flex-1 space-y-3 w-full">
                                    <div>
                                        <span className="text-xs text-slate-400">ลิงก์สำหรับแชร์ให้นักเรียน / เพื่อนครู</span>
                                        <div className="mt-1 flex gap-2">
                                            <input
                                                type="text"
                                                readOnly
                                                value={shareUrl}
                                                className="flex-1 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs text-teal-200"
                                            />
                                            <button
                                                type="button"
                                                onClick={handleCopyLink}
                                                className="px-3 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-xs font-semibold text-white shrink-0"
                                            >
                                                {copied ? 'คัดลอกแล้ว ✓' : 'คัดลอกลิงก์'}
                                            </button>
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap gap-2">
                                        <button
                                            type="button"
                                            onClick={handleDownloadQrPng}
                                            className="px-3 py-2 rounded-lg border border-amber-400/50 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 text-xs font-semibold"
                                        >
                                            ดาวน์โหลดรูป QR Code (PNG)
                                        </button>
                                        <button
                                            type="button"
                                            onClick={handleToggleActive}
                                            className={`px-3 py-2 rounded-lg border text-xs font-semibold ${
                                                shareLink.is_active
                                                    ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                                                    : 'border-red-400/50 bg-red-500/15 text-red-200'
                                            }`}
                                        >
                                            {shareLink.is_active ? 'สถานะ: เปิดรับการประเมิน' : 'สถานะ: ปิดรับชั่วคราว'}
                                        </button>
                                    </div>
                                </div>
                            </div>

                            {/* เลือกกลุ่มผู้ประเมิน */}
                            <div className="space-y-2">
                                <label className="text-xs font-semibold text-slate-300">
                                    กำหนดกลุ่มผู้มีสิทธิ์ประเมินผ่านลิงก์นี้
                                </label>
                                <div className="grid grid-cols-3 gap-2">
                                    {[
                                        { code: 'ALL', label: 'นักเรียน และ เพื่อนครู' },
                                        { code: 'STUDENT', label: 'เฉพาะนักเรียน' },
                                        { code: 'TEACHER', label: 'เฉพาะเพื่อนครู' }
                                    ].map(opt => (
                                        <button
                                            key={opt.code}
                                            type="button"
                                            onClick={() => handleAudienceChange(opt.code as TargetAudience)}
                                            className={`py-2 px-2.5 rounded-lg border text-xs font-medium transition ${
                                                shareLink.target_audience === opt.code
                                                    ? 'border-teal-400 bg-teal-500/20 text-teal-200'
                                                    : 'border-slate-700 bg-slate-800 text-slate-300'
                                            }`}
                                        >
                                            {opt.label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {/* การ์ดสรุปคะแนนเฉลี่ย */}
                            <div className="grid grid-cols-3 gap-3">
                                <div className="rounded-xl border border-slate-700 bg-slate-800/70 p-3 text-center">
                                    <div className="text-xs text-slate-400">คะแนนเฉลี่ยรวม</div>
                                    <div className="text-xl font-bold text-white mt-1">{calcAvg(evaluations)} / 5</div>
                                    <div className="text-[11px] text-slate-400">จาก {evaluations.length} คน</div>
                                </div>
                                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-center">
                                    <div className="text-xs text-emerald-300">นักเรียนประเมิน</div>
                                    <div className="text-xl font-bold text-emerald-200 mt-1">{calcAvg(studentEvals)}</div>
                                    <div className="text-[11px] text-emerald-300/80">{studentEvals.length} คน</div>
                                </div>
                                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-center">
                                    <div className="text-xs text-amber-300">เพื่อนครูประเมิน</div>
                                    <div className="text-xl font-bold text-amber-200 mt-1">{calcAvg(teacherEvals)}</div>
                                    <div className="text-[11px] text-amber-300/80">{teacherEvals.length} ท่าน</div>
                                </div>
                            </div>

                            {/* รายการความคิดเห็นล่าสุด */}
                            <div className="space-y-2">
                                <h3 className="text-xs font-semibold text-slate-300">รายการประเมินและข้อเสนอแนะ</h3>
                                {evaluations.length === 0 ? (
                                    <div className="rounded-xl border border-slate-800 p-6 text-center text-xs text-slate-400">
                                        ยังไม่มีผู้ประเมินสื่อรายการนี้
                                    </div>
                                ) : (
                                    evaluations.map(ev => (
                                        <div
                                            key={ev.id}
                                            className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs space-y-1"
                                        >
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-2">
                                                    <span
                                                        className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                                            ev.evaluator_role === 'TEACHER'
                                                                ? 'bg-amber-500/20 text-amber-300'
                                                                : 'bg-emerald-500/20 text-emerald-300'
                                                        }`}
                                                    >
                                                        {ev.evaluator_role === 'TEACHER' ? 'เพื่อนครู' : 'นักเรียน'}
                                                    </span>
                                                    <span className="font-semibold text-slate-200">
                                                        {ev.evaluator_name || 'ไม่ระบุชื่อ'}
                                                    </span>
                                                    {ev.evaluator_detail && (
                                                        <span className="text-slate-400">({ev.evaluator_detail})</span>
                                                    )}
                                                </div>
                                                <span className="font-bold text-teal-300">
                                                    {Number(ev.avg_score).toFixed(2)} / 5.00
                                                </span>
                                            </div>
                                            {ev.comment && <p className="text-slate-300 pt-1">{ev.comment}</p>}
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}