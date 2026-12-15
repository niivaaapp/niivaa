import { getPublicMediaEvalContext } from '@/app/(smart-school)/smartschool/academic/media/eval-actions'
import MediaEvalFormClient from './MediaEvalFormClient'

export default async function PublicMediaEvaluationPage({
    params
}: {
    params: Promise<{ token: string }>
}) {
    const { token } = await params
    const res = await getPublicMediaEvalContext(token)

    if (!res.success || !res.data) {
        return (
            <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-4">
                <div className="max-w-md w-full rounded-2xl border border-amber-500/40 bg-slate-900 p-6 text-center space-y-3">
                    <div className="text-3xl">⚠️</div>
                    <h1 className="text-lg font-bold text-amber-300">ไม่สามารถเปิดแบบประเมินได้</h1>
                    <p className="text-sm text-slate-300">{res.error || 'ลิงก์ไม่ถูกต้องหรือปิดรับการประเมินแล้ว'}</p>
                </div>
            </div>
        )
    }

    return <MediaEvalFormClient token={token} context={res.data} />
}