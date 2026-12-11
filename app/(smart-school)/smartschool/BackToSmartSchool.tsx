import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'

export default function BackToSmartSchool({ label = 'กลับหน้าหลัก SmartSchool' }: { label?: string }) {
    return (
        <Link
            href="/smartschool"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#002B49] hover:bg-[#008080] border border-teal-500/50 hover:border-[#98FB98] text-xs font-bold text-teal-100 hover:text-white transition-all shadow print:hidden"
        >
            <ArrowLeft className="w-4 h-4 text-[#98FB98]" />
            <span>{label}</span>
        </Link>
    )
}