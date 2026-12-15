'use client'

import { useEffect, useState } from 'react'
import {
    submitPublicMediaEvaluation,
    type EvaluatorRole,
    type TargetAudience
} from '@/app/(smart-school)/smartschool/academic/media/eval-actions'

const CRITERIA_BY_ROLE: Record<EvaluatorRole, string[]> = {
    STUDENT: [
        '1. สื่อมีความน่าสนใจ ภาพและเสียงชัดเจน ดึงดูดความตั้งใจเรียน',
        '2. เนื้อหาอธิบายเข้าใจง่าย ลำดับขั้นตอนชัดเจน',
        '3. ช่วยให้เข้าใจบทเรียนและทำแบบฝึกหัด/ใบงานได้ดีขึ้น',
        '4. ใช้งานสะดวก เหมาะสมกับเวลาเรียนและอุปกรณ์ที่ใช้',
        '5. ความพึงพอใจโดยรวมต่อสื่อการเรียนรู้นี้'
    ],
    TEACHER: [
        '1. ความสอดคล้องกับมาตรฐานการเรียนรู้ ตัวชี้วัด และจุดประสงค์',
        '2. ความถูกต้อง ครบถ้วน และทันสมัยของเนื้อหาสาระ',
        '3. การออกแบบสื่อ ความสวยงาม การใช้ภาษา และสื่อความหมาย',
        '4. ความเหมาะสมในการนำไปใช้จัดกิจกรรมการเรียนรู้ (Active Learning)',
        '5. ศักยภาพในการนำไปประยุกต์ใช้หรือเผยแพร่เป็นแบบอย่าง (วPA)'
    ]
}

const SCORE_LABELS = ['ปรับปรุง', 'พอใช้', 'ปานกลาง', 'ดี', 'ดีมาก']

export default function MediaEvalFormClient({
    token,
    context
}: {
    token: string
    context: {
        mediaTitle: string
        subjectName: string
        gradeLevel: string
        mediaType: string
        mediaUrl: string
        creatorName: string
        targetAudience: TargetAudience
        schoolName: string
        schoolLogo: string
    }
}) {
    const initialRole: EvaluatorRole =
        context.targetAudience === 'TEACHER' ? 'TEACHER' : 'STUDENT'

    const [role, setRole] = useState<EvaluatorRole>(initialRole)
    const [name, setName] = useState('')
    const [detail, setDetail] = useState('')
    const [scores, setScores] = useState<[number, number, number, number, number]>([5, 5, 5, 5, 5])
    const [comment, setComment] = useState('')
    const [submitting, setSubmitting] = useState(false)
    const [submitted, setSubmitted] = useState(false)
    const [alreadySubmittedBefore, setAlreadySubmittedBefore] = useState(false)
    const [errorMsg, setErrorMsg] = useState('')

    const storageKey = `niivaa_media_eval_${token}`

    useEffect(() => {
        if (typeof window !== 'undefined' && window.localStorage.getItem(storageKey)) {
            setAlreadySubmittedBefore(true)
        }
    }, [storageKey])

    const handleScoreChange = (index: number, value: number) => {
        setScores(prev => {
            const next = [...prev] as [number, number, number, number, number]
            next[index] = value
            return next
        })
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        setErrorMsg('')
        setSubmitting(true)

        const res = await submitPublicMediaEvaluation({
            token,
            evaluator_role: role,
            evaluator_name: name,
            evaluator_detail: detail,
            scores,
            comment,
            client_fingerprint: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 80) : ''
        })

        setSubmitting(false)
        if (!res.success) {
            setErrorMsg(res.error || 'บันทึกผลประเมินไม่สำเร็จ')
            return
        }

        if (typeof window !== 'undefined') {
            window.localStorage.setItem(storageKey, new Date().toISOString())
        }
        setSubmitted(true)
    }

    if (submitted) {
        return (
            <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-4">
                <div className="max-w-md w-full rounded-2xl border border-emerald-400/50 bg-slate-900 p-6 text-center space-y-4">
                    <div className="mx-auto w-14 h-14 rounded-full bg-emerald-500/20 border border-emerald-400 flex items-center justify-center text-2xl text-emerald-300">
                        ✓
                    </div>
                    <h1 className="text-xl font-bold text-emerald-300">บันทึกผลการประเมินเรียบร้อยแล้ว</h1>
                    <p className="text-sm text-slate-300">
                        ขอบคุณที่ร่วมประเมินสื่อ <span className="font-semibold text-white">“{context.mediaTitle}”</span>
                    </p>
                    <button
                        type="button"
                        onClick={() => {
                            setSubmitted(false)
                            setName('')
                            setDetail('')
                            setComment('')
                        }}
                        className="text-xs text-teal-300 underline hover:text-teal-200"
                    >
                        ส่งแบบประเมินเพิ่มเติม (กรณีใช้เครื่องร่วมกัน)
                    </button>
                </div>
            </div>
        )
    }

    const questions = CRITERIA_BY_ROLE[role]

    return (
        <div className="min-h-screen bg-slate-950 text-white py-6 px-4">
            <div className="max-w-xl mx-auto space-y-5">
                {/* Header สถานศึกษาและข้อมูลสื่อ */}
                <div className="rounded-2xl border border-teal-500/40 bg-slate-900 p-5 space-y-3">
                    <div className="flex items-center gap-3">
                        {context.schoolLogo && (
                            <img
                                src={context.schoolLogo}
                                alt="โลโก้โรงเรียน"
                                className="w-11 h-11 rounded-lg object-contain bg-white p-1"
                            />
                        )}
                        <div>
                            <p className="text-xs text-teal-300 font-medium">{context.schoolName}</p>
                            <h1 className="text-lg font-bold text-white leading-snug">
                                แบบประเมินคุณภาพสื่อการเรียนรู้
                            </h1>
                        </div>
                    </div>

                    <div className="rounded-xl bg-slate-800/80 border border-slate-700 p-3.5 space-y-1 text-sm">
                        <div className="font-semibold text-amber-300 text-base">{context.mediaTitle}</div>
                        <div className="text-slate-300 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                            {context.subjectName && <span>รายวิชา: {context.subjectName}</span>}
                            {context.gradeLevel && <span>ระดับชั้น: {context.gradeLevel}</span>}
                            {context.creatorName && <span>ผู้จัดทำ: {context.creatorName}</span>}
                        </div>
                        {context.mediaUrl && (
                            <div className="pt-2">
                                <a
                                    href={context.mediaUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium transition"
                                >
                                    เปิดดูสื่อการเรียนรู้ ↗
                                </a>
                            </div>
                        )}
                    </div>

                    {alreadySubmittedBefore && (
                        <div className="rounded-lg border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                            เครื่องนี้เคยส่งแบบประเมินสื่อนี้แล้ว (หากใช้งานร่วมกันหลายคนสามารถส่งเพิ่มได้)
                        </div>
                    )}
                </div>

                {/* แบบฟอร์มประเมิน */}
                <form onSubmit={handleSubmit} className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-5">
                    {/* เลือกสถานะผู้ประเมิน */}
                    {context.targetAudience === 'ALL' && (
                        <div className="space-y-2">
                            <label className="block text-sm font-semibold text-slate-200">
                                สถานะผู้ประเมิน
                            </label>
                            <div className="grid grid-cols-2 gap-2.5">
                                <button
                                    type="button"
                                    onClick={() => setRole('STUDENT')}
                                    className={`py-2.5 px-3 rounded-xl border text-sm font-semibold transition ${
                                        role === 'STUDENT'
                                            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                                            : 'border-slate-700 bg-slate-800 text-slate-300 hover:border-slate-600'
                                    }`}
                                >
                                    นักเรียน
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setRole('TEACHER')}
                                    className={`py-2.5 px-3 rounded-xl border text-sm font-semibold transition ${
                                        role === 'TEACHER'
                                            ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                                            : 'border-slate-700 bg-slate-800 text-slate-300 hover:border-slate-600'
                                    }`}
                                >
                                    เพื่อนครู / ผู้เชี่ยวชาญ
                                </button>
                            </div>
                        </div>
                    )}

                    {/* ข้อมูลผู้ประเมิน */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="block text-xs text-slate-300 mb-1">
                                {role === 'STUDENT' ? 'ชื่อ-สกุล (ไม่ระบุก็ได้)' : 'ชื่อ-สกุล ผู้ประเมิน'}
                            </label>
                            <input
                                type="text"
                                value={name}
                                onChange={e => setName(e.target.value)}
                                placeholder={role === 'STUDENT' ? 'เช่น ด.ช.รักเรียน ใจดี' : 'เช่น นายสมชาย ใจดี'}
                                className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white placeholder-slate-400 focus:border-teal-400 focus:outline-none"
                            />
                        </div>
                        <div>
                            <label className="block text-xs text-slate-300 mb-1">
                                {role === 'STUDENT' ? 'ชั้น / ห้อง / เลขที่' : 'ตำแหน่ง / กลุ่มสาระฯ'}
                            </label>
                            <input
                                type="text"
                                value={detail}
                                onChange={e => setDetail(e.target.value)}
                                placeholder={role === 'STUDENT' ? 'เช่น ม.3/1 เลขที่ 12' : 'เช่น ครู คศ.2 กลุ่มสาระฯ วิทย์'}
                                className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white placeholder-slate-400 focus:border-teal-400 focus:outline-none"
                            />
                        </div>
                    </div>

                    {/* เกณฑ์ประเมิน 5 ด้าน */}
                    <div className="space-y-4">
                        <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                            <span className="text-sm font-semibold text-teal-300">
                                รายการประเมิน ({role === 'STUDENT' ? 'สำหรับนักเรียน' : 'สำหรับเพื่อนครู / วPA'})
                            </span>
                            <span className="text-xs text-slate-400">5 = ดีมาก, 1 = ปรับปรุง</span>
                        </div>

                        {questions.map((label, idx) => (
                            <div key={idx} className="rounded-xl bg-slate-800/60 border border-slate-700/80 p-3.5 space-y-2.5">
                                <p className="text-sm text-slate-100 leading-relaxed">{label}</p>
                                <div className="grid grid-cols-5 gap-1.5">
                                    {[1, 2, 3, 4, 5].map(val => {
                                        const active = scores[idx] === val
                                        return (
                                            <button
                                                key={val}
                                                type="button"
                                                onClick={() => handleScoreChange(idx, val)}
                                                className={`py-2 rounded-lg border text-center transition ${
                                                    active
                                                        ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200 font-bold'
                                                        : 'border-slate-700 bg-slate-900/70 text-slate-300 hover:border-slate-500'
                                                }`}
                                            >
                                                <div className="text-sm">{val}</div>
                                                <div className="text-[10px] opacity-80">{SCORE_LABELS[val - 1]}</div>
                                            </button>
                                        )
                                    })}
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* ข้อเสนอแนะ */}
                    <div>
                        <label className="block text-xs text-slate-300 mb-1">
                            ข้อเสนอแนะเพิ่มเติม / จุดที่ประทับใจ
                        </label>
                        <textarea
                            rows={3}
                            value={comment}
                            onChange={e => setComment(e.target.value)}
                            placeholder="พิมพ์ข้อเสนอแนะเพื่อพัฒนาสื่อการเรียนรู้..."
                            className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white placeholder-slate-400 focus:border-teal-400 focus:outline-none"
                        />
                    </div>

                    {errorMsg && (
                        <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
                            {errorMsg}
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={submitting}
                        className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-sm transition shadow-lg"
                    >
                        {submitting ? 'กำลังบันทึกผลการประเมิน...' : 'ส่งผลการประเมินสื่อ'}
                    </button>
                </form>
            </div>
        </div>
    )
}