'use server'

import crypto from 'crypto'
import { revalidatePath } from 'next/cache'
import { createClient as createServerClient } from '@/utils/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'

export type EvaluatorRole = 'STUDENT' | 'TEACHER'
export type TargetAudience = 'ALL' | 'STUDENT' | 'TEACHER'

// ============================================================================
// Helpers & Multi-Tenant Resolver
// ============================================================================

function getAdminSupabase() {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!url || !serviceKey) {
        throw new Error('ไม่พบการตั้งค่า SUPABASE_SERVICE_ROLE_KEY')
    }
    return createAdminClient(url, serviceKey, {
        auth: { autoRefreshToken: false, persistSession: false }
    })
}

function round2(val: unknown): number {
    const n = Number(val || 0)
    if (!Number.isFinite(n)) return 0
    const r = Math.round((n + Number.EPSILON) * 100) / 100
    return Object.is(r, -0) ? 0 : r
}

function generateShortToken(): string {
    return crypto.randomBytes(6).toString('base64url') // ยาว 8 ตัวอักษร สแกน QR ง่าย
}

async function resolveCurrentSchool(supabase: any) {
    const { data: authData } = await supabase.auth.getUser()
    const user = authData?.user
    if (!user) return null

    let schoolId: string | null = null

    const { data: empByUid } = await supabase
        .schema('core')
        .from('employees')
        .select('school_id')
        .eq('user_id', user.id)
        .limit(1)
        .maybeSingle()

    if (empByUid?.school_id) {
        schoolId = empByUid.school_id
    } else if (user.email) {
        const { data: empByEmail } = await supabase
            .schema('core')
            .from('employees')
            .select('school_id')
            .ilike('email', user.email)
            .limit(1)
            .maybeSingle()
        if (empByEmail?.school_id) schoolId = empByEmail.school_id
    }

    if (!schoolId) {
        const { data: ownedSchool } = await supabase
            .schema('core')
            .from('schools')
            .select('id, name')
            .eq('owner_id', user.id)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle()
        return ownedSchool || null
    }

    const { data: school } = await supabase
        .schema('core')
        .from('schools')
        .select('id, name')
        .eq('id', schoolId)
        .maybeSingle()

    return school || null
}

// ============================================================================
// 1. ฝั่งครู: สร้างหรือดึงลิงก์แชร์ + สรุปผลประเมินสื่อ
// ============================================================================

export async function getOrCreateMediaShareLink(input: {
    media_id: string
    media_title: string
    subject_name?: string
    grade_level?: string
    media_type?: string
    media_url?: string
    creator_name?: string
    creator_emp_code?: string
}) {
    const supabase = await createServerClient()
    try {
        const school = await resolveCurrentSchool(supabase)
        if (!school) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลสถานศึกษา' }

        const { data: existing, error: selErr } = await supabase
            .schema('core')
            .from('media_share_links')
            .select('*')
            .eq('school_id', school.id)
            .eq('media_id', input.media_id)
            .maybeSingle()

        if (selErr) throw selErr

        let shareLink = existing
        if (!shareLink) {
            const { data: inserted, error: insErr } = await supabase
                .schema('core')
                .from('media_share_links')
                .insert({
                    school_id: school.id,
                    media_id: input.media_id,
                    share_token: generateShortToken(),
                    media_title: String(input.media_title || 'สื่อการเรียนรู้').trim(),
                    subject_name: input.subject_name?.trim() || null,
                    grade_level: input.grade_level?.trim() || null,
                    media_type: input.media_type?.trim() || null,
                    media_url: input.media_url?.trim() || null,
                    creator_name: input.creator_name?.trim() || null,
                    creator_emp_code: input.creator_emp_code?.trim() || null,
                    target_audience: 'ALL',
                    is_active: true
                })
                .select('*')
                .single()

            if (insErr) throw insErr
            shareLink = inserted
        } else {
            // อัปเดตชื่อสื่อ/ลิงก์ล่าสุดให้ตรงกับหน้าหลักเสมอ
            const { data: updated } = await supabase
                .schema('core')
                .from('media_share_links')
                .update({
                    media_title: String(input.media_title || shareLink.media_title).trim(),
                    subject_name: input.subject_name?.trim() ?? shareLink.subject_name,
                    grade_level: input.grade_level?.trim() ?? shareLink.grade_level,
                    media_type: input.media_type?.trim() ?? shareLink.media_type,
                    media_url: input.media_url?.trim() ?? shareLink.media_url,
                    creator_name: input.creator_name?.trim() ?? shareLink.creator_name,
                    updated_at: new Date().toISOString()
                })
                .eq('id', shareLink.id)
                .eq('school_id', school.id)
                .select('*')
                .single()

            if (updated) shareLink = updated
        }

        // ดึงรายการประเมินทั้งหมดของสื่อนี้
        const { data: evals, error: evalErr } = await supabase
            .schema('core')
            .from('media_evaluations')
            .select('*')
            .eq('school_id', school.id)
            .eq('media_id', input.media_id)
            .order('created_at', { ascending: false })

        if (evalErr) throw evalErr

        return {
            success: true,
            data: {
                shareLink,
                evaluations: evals || []
            }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function updateMediaShareSettings(params: {
    shareLinkId: string
    is_active?: boolean
    target_audience?: TargetAudience
    regenerateToken?: boolean
}) {
    const supabase = await createServerClient()
    try {
        const school = await resolveCurrentSchool(supabase)
        if (!school) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลสถานศึกษา' }

        const patch: Record<string, any> = {
            updated_at: new Date().toISOString()
        }
        if (typeof params.is_active === 'boolean') patch.is_active = params.is_active
        if (params.target_audience) patch.target_audience = params.target_audience
        if (params.regenerateToken) patch.share_token = generateShortToken()

        const { data, error } = await supabase
            .schema('core')
            .from('media_share_links')
            .update(patch)
            .eq('id', params.shareLinkId)
            .eq('school_id', school.id)
            .select('*')
            .single()

        if (error) throw error

        revalidatePath('/smartschool/academic/media')
        return { success: true, shareLink: data }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 2. ฝั่งสาธารณะ (นักเรียน / เพื่อนครู): โหลดข้อมูลสื่อและส่งผลประเมิน
// ============================================================================

export async function getPublicMediaEvalContext(token: string) {
    try {
        const cleanToken = String(token || '').trim()
        if (!cleanToken) return { success: false, error: 'ลิงก์ประเมินไม่ถูกต้อง' }

        const admin = getAdminSupabase()
        const { data: link, error } = await admin
            .schema('core')
            .from('media_share_links')
            .select('*')
            .eq('share_token', cleanToken)
            .maybeSingle()

        if (error) throw error
        if (!link) return { success: false, error: 'ไม่พบแบบประเมินสื่อนี้ในระบบ' }
        if (!link.is_active) {
            return { success: false, error: 'ครูผู้สอนปิดรับการประเมินสำหรับสื่อรายการนี้แล้ว' }
        }
        if (link.expires_at && new Date(link.expires_at).getTime() < Date.now()) {
            return { success: false, error: 'ลิงก์ประเมินสื่อนี้หมดอายุแล้ว' }
        }

        const [schoolRes, settingsRes] = await Promise.all([
            admin.schema('core').from('schools').select('name').eq('id', link.school_id).maybeSingle(),
            admin
                .schema('core')
                .from('school_settings')
                .select('school_name, logo_url')
                .eq('school_id', link.school_id)
                .maybeSingle()
        ])

        return {
            success: true,
            data: {
                shareLinkId: link.id,
                mediaTitle: link.media_title,
                subjectName: link.subject_name || '',
                gradeLevel: link.grade_level || '',
                mediaType: link.media_type || '',
                mediaUrl: link.media_url || '',
                creatorName: link.creator_name || '',
                targetAudience: link.target_audience as TargetAudience,
                schoolName: settingsRes.data?.school_name || schoolRes.data?.name || 'สถานศึกษา',
                schoolLogo: settingsRes.data?.logo_url || ''
            }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function submitPublicMediaEvaluation(payload: {
    token: string
    evaluator_role: EvaluatorRole
    evaluator_name?: string
    evaluator_detail?: string
    scores: [number, number, number, number, number]
    comment?: string
    client_fingerprint?: string
}) {
    try {
        const cleanToken = String(payload.token || '').trim()
        if (!cleanToken) return { success: false, error: 'ไม่พบรหัสอ้างอิงแบบประเมิน' }

        const admin = getAdminSupabase()
        const { data: link, error: linkErr } = await admin
            .schema('core')
            .from('media_share_links')
            .select('id, school_id, media_id, is_active, target_audience, expires_at')
            .eq('share_token', cleanToken)
            .maybeSingle()

        if (linkErr) throw linkErr
        if (!link || !link.is_active) {
            return { success: false, error: 'แบบประเมินนี้ปิดรับคำตอบแล้ว' }
        }
        if (link.expires_at && new Date(link.expires_at).getTime() < Date.now()) {
            return { success: false, error: 'ลิงก์ประเมินนี้หมดอายุแล้ว' }
        }

        if (link.target_audience !== 'ALL' && link.target_audience !== payload.evaluator_role) {
            return { success: false, error: 'แบบประเมินนี้ไม่ได้เปิดรับกลุ่มผู้ประเมินที่คุณเลือก' }
        }

        const clamped = payload.scores.map(s => {
            const n = Math.round(Number(s) || 0)
            return Math.min(5, Math.max(1, n))
        })

        if (clamped.length !== 5 || clamped.some(n => n < 1 || n > 5)) {
            return { success: false, error: 'กรุณาให้คะแนนครบทั้ง 5 ด้าน (1–5 คะแนน)' }
        }

        const avgScore = round2(clamped.reduce((sum, x) => sum + x, 0) / 5)

        const { error: insErr } = await admin
            .schema('core')
            .from('media_evaluations')
            .insert({
                school_id: link.school_id,
                media_id: link.media_id,
                share_link_id: link.id,
                evaluator_role: payload.evaluator_role,
                evaluator_name: payload.evaluator_name?.trim().slice(0, 120) || null,
                evaluator_detail: payload.evaluator_detail?.trim().slice(0, 150) || null,
                score_1: clamped[0],
                score_2: clamped[1],
                score_3: clamped[2],
                score_4: clamped[3],
                score_5: clamped[4],
                avg_score: avgScore,
                comment: payload.comment?.trim().slice(0, 1000) || null,
                client_fingerprint: payload.client_fingerprint?.trim().slice(0, 100) || null
            })

        if (insErr) throw insErr

        revalidatePath('/smartschool/academic/media')
        return { success: true, avgScore }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}