'use client'

import { useState, useEffect, useMemo } from 'react'
import { useParams } from 'next/navigation'
import { createBrowserClient } from '@supabase/ssr'
import { Star, CheckCircle2, BookOpen, Send } from 'lucide-react'

const EVAL_CRITERIA = [
    { key: 'score_clarity', label: '1. ความชัดเจน เข้าใจง่าย เนื้อหาไม่ซับซ้อน' },
    { key: 'score_engagement', label: '2. ความน่าสนใจ ภาพ/สี/เสียงสวยงามทันสมัย' },
    { key: 'score_relevance', label: '3. ตรงกับบทเรียนหรือกิจกรรมที่เรียน' },
    { key: 'score_usefulness', label: '4. ช่วยให้เข้าใจบทเรียนและจดจำได้ดียิ่งขึ้น' }
] as const

export default function StudentMediaEvaluationPage() {
    const params = useParams()
    const mediaId = String(params?.id || '')

    const supabase = useMemo(
        () =>
            createBrowserClient(
                process.env.NEXT_PUBLIC_SUPABASE_URL!,
                process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
            ),
        []
    )

    const [media, setMedia] = useState<any>(null)
    const [isLoading, setIsLoading] = useState(true)
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [submitted, setSubmitted] = useState(false)

    const [studentClass, setStudentClass] = useState('')
    const [scores, setScores] = useState({
        score_clarity: 5,
        score_engagement: 5,
        score_relevance: 5,
        score_usefulness: 5
    })
    const [comment, setComment] = useState('')

    useEffect(() => {
        async function loadMedia() {
            if (!mediaId) return
            const { data } = await supabase
                .schema('core')
                .from('academic_media')
                .select('id, school_id, topic_title, owner_name, learning_area, grade_level, subject_name')
                .eq('id', mediaId)
                .maybeSingle()

            setMedia(data || null)
            setIsLoading(false)
        }
        loadMedia()
    }, [mediaId, supabase])

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!media) return
        setIsSubmitting(true)
        try {
            const overall =
                (scores.score_clarity +
                    scores.score_engagement +
                    scores.score_relevance +
                    scores.score_usefulness) /
                4

            const { error } = await supabase
                .schema('core')
                .from('academic_media_evaluations')
                .insert({
                    school_id: media.school_id,
                    media_id: media.id,
                    student_class: studentClass.trim() || null,
                    ...scores,
                    overall_score: Number(overall.toFixed(2)),
                    comment: comment.trim() || null
                })

            if (error) throw error
            setSubmitted(true)
        } catch (err: any) {
            alert('ส่งแบบประเมินไม่สำเร็จ: ' + (err.message || 'กรุณาลองใหม่'))
        } finally {
            setIsSubmitting(false)
        }
    }

    if (isLoading) {
        return (
            <div className="min-h-screen bg-[#0B1325] text-teal-300 flex items-center justify-center font-bold p-4">
                กำลังโหลดแบบประเมินสื่อการสอน...
            </div>
        )
    }

    if (!media) {
        return (
            <div className="min-h-screen bg-[#0B1325] text-white flex items-center justify-center p-4 text-center">
                <div className="bg-[#111A2E] border border-gray-800 rounded-2xl p-6 max-w-md">
                    ไม่พบข้อมูลสื่อการเรียนการสอน หรือสื่อนี้ปิดรับการประเมินแล้ว
                </div>
            </div>
        )
    }

    if (submitted) {
        return (
            <div className="min-h-screen bg-[#0B1325] text-white flex items-center justify-center p-4">
                <div className="bg-[#002B49] border border-emerald-400/60 rounded-2xl p-8 max-w-md w-full text-center space-y-4 shadow-2xl">
                    <CheckCircle2 className="w-14 h-14 text-[#98FB98] mx-auto" />
                    <h1 className="text-xl font-black text-[#98FB98]">บันทึกผลประเมินเรียบร้อยแล้ว</h1>
                    <p className="text-xs text-gray-200 leading-relaxed">
                        ขอบคุณสำหรับความคิดเห็น ข้อมูลของคุณจะช่วยให้คุณครูพัฒนาสื่อการสอนให้ดียิ่งขึ้น
                    </p>
                </div>
            </div>
        )
    }

    return (
        <div className="min-h-screen bg-[#0B1325] text-white p-4 flex items-center justify-center font-sans">
            <form
                onSubmit={handleSubmit}
                className="bg-[#111A2E] border border-teal-500/50 rounded-2xl w-full max-w-lg p-6 space-y-5 shadow-2xl"
            >
                <div className="border-b border-gray-800 pb-4 space-y-1">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#98FB98]">
                        <BookOpen className="w-3.5 h-3.5" /> แบบประเมินคุณภาพสื่อการสอน (สำหรับผู้เรียน)
                    </div>
                    <h1 className="text-lg font-black text-white leading-snug">{media.topic_title}</h1>
                    <p className="text-xs text-teal-300">
                        ครูผู้สอน: {media.owner_name} • {media.subject_name || media.learning_area} ({media.grade_level})
                    </p>
                </div>

                <div>
                    <label className="text-xs text-gray-300 block mb-1">ห้องเรียนของคุณ (เช่น ม.2/1)</label>
                    <input
                        type="text"
                        value={studentClass}
                        onChange={e => setStudentClass(e.target.value)}
                        placeholder="ระบุห้องเรียน (ไม่บังคับ)"
                        className="w-full bg-[#0B1325] border border-gray-700 rounded-xl px-3.5 py-2 text-sm text-white"
                    />
                </div>

                <div className="space-y-3">
                    {EVAL_CRITERIA.map(item => {
                        const currentVal = scores[item.key]
                        return (
                            <div key={item.key} className="bg-[#0B1325] border border-gray-800 rounded-xl p-3.5 space-y-2">
                                <div className="text-xs font-bold text-gray-200">{item.label}</div>
                                <div className="flex items-center justify-between gap-2">
                                    {[1, 2, 3, 4, 5].map(star => (
                                        <button
                                            key={star}
                                            type="button"
                                            onClick={() => setScores(p => ({ ...p, [item.key]: star }))}
                                            className={`flex-1 py-2 rounded-lg border text-xs font-bold flex items-center justify-center gap-1 transition ${
                                                currentVal >= star
                                                    ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                                                    : 'bg-[#111A2E] border-gray-800 text-gray-500'
                                            }`}
                                        >
                                            <Star
                                                className={`w-3.5 h-3.5 ${
                                                    currentVal >= star ? 'fill-amber-400 text-amber-400' : ''
                                                }`}
                                            />
                                            {star}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )
                    })}
                </div>

                <div>
                    <label className="text-xs text-gray-300 block mb-1">ข้อเสนอแนะเพิ่มเติมถึงคุณครู (ถ้ามี)</label>
                    <textarea
                        rows={2}
                        value={comment}
                        onChange={e => setComment(e.target.value)}
                        placeholder="เช่น ภาพสวยเข้าใจง่ายมาก อยากให้มีตัวอย่างเพิ่ม..."
                        className="w-full bg-[#0B1325] border border-gray-700 rounded-xl px-3.5 py-2 text-sm text-white resize-none"
                    />
                </div>

                <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:brightness-110 text-sm font-bold text-white flex items-center justify-center gap-2 shadow-lg"
                >
                    <Send className="w-4 h-4" />
                    {isSubmitting ? 'กำลังส่งผลประเมิน...' : 'ส่งผลประเมินสื่อการสอน'}
                </button>
            </form>
        </div>
    )
}