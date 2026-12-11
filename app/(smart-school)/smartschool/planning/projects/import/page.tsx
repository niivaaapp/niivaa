'use client'

import { useState } from 'react'
import { ArrowLeft, UploadCloud, Download, CheckCircle2, AlertCircle } from 'lucide-react'
import Link from 'next/link'
import Image from 'next/image'
import * as XLSX from 'xlsx'
import { importPlanData } from './actions'

const TEMPLATE_HEADERS = [
    'fiscal_year',
    'department_id',
    'projects.id',
    'projects.name',
    'activity.id',
    'activity.name',
    'subdepartment_id',
    'emp_code',
    'objective',
    'budget_allocated',
    'fund_type',
    'start_date',
    'end_date'
]

const TEMPLATE_LABELS_TH = [
    'ปีงบประมาณ (พ.ศ.)',
    'รหัสกลุ่มบริหาร',
    'รหัสโครงการ',
    'ชื่อโครงการ',
    'รหัสกิจกรรม',
    'ชื่อกิจกรรม',
    'รหัสงานย่อย (subdepartment_id)',
    'รหัสผู้รับผิดชอบ',
    'วัตถุประสงค์',
    'งบประมาณจัดสรร (บาท)',
    'ประเภทเงิน',
    'วันที่เริ่มต้น (YYYY-MM-DD)',
    'วันที่สิ้นสุด (YYYY-MM-DD)'
]

const TEMPLATE_SAMPLE_ROW = [
    2570,
    'D01',
    'P70-01',
    'โครงการพัฒนาสภาพแวดล้อมและแหล่งเรียนรู้',
    'A70-01-01',
    'กิจกรรมสวนสวย โรงเรียนงาม',
    'SD01',
    'EMP001',
    'เพื่อปรับปรุงภูมิทัศน์ให้เอื้อต่อการเรียนรู้',
    43000,
    'เงินอุดหนุนรายหัว',
    '2026-11-19',
    '2026-11-27'
]

export default function ImportProjects() {
    const [file, setFile] = useState<File | null>(null)
    const [isUploading, setIsUploading] = useState(false)
    const [uploadStatus, setUploadStatus] = useState<'idle' | 'success' | 'error'>('idle')
    const [statusMessage, setStatusMessage] = useState('')

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            setFile(e.target.files[0])
            setUploadStatus('idle')
            setStatusMessage('')
        }
    }

    const handleDownloadTemplate = () => {
        const ws = XLSX.utils.aoa_to_sheet([
            TEMPLATE_HEADERS,
            TEMPLATE_LABELS_TH,
            TEMPLATE_SAMPLE_ROW
        ])
        const wb = XLSX.utils.book_new()
        XLSX.utils.book_append_sheet(wb, ws, 'Plan_Import')
        XLSX.writeFile(wb, 'SmartSchool_Plan_Import_Template.xlsx')
    }

    const handleUpload = async () => {
        if (!file) return
        setIsUploading(true)
        setUploadStatus('idle')
        setStatusMessage('')

        const reader = new FileReader()
        reader.onload = async (e) => {
            try {
                const data = e.target?.result
                const workbook = XLSX.read(data, { type: 'array' })
                const worksheet = workbook.Sheets[workbook.SheetNames[0]]
                const rawRows = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as any[][]

                if (rawRows.length < 3) {
                    throw new Error('รูปแบบไฟล์ไม่ถูกต้อง (ต้องมีหัวคอลัมน์แถว 1, คำอธิบายแถว 2, และข้อมูลเริ่มแถว 3)')
                }

                const headers = (rawRows[0] || []).map((h) => String(h ?? '').trim())
                const jsonData: Record<string, any>[] = []

                for (let i = 2; i < rawRows.length; i++) {
                    const row = rawRows[i]
                    const isEmptyRow =
                        !row ||
                        row.every((cell) => cell === undefined || cell === null || String(cell).trim() === '')
                    if (isEmptyRow) continue

                    const rowData: Record<string, any> = {}
                    headers.forEach((header, index) => {
                        if (header) rowData[header] = row[index]
                    })
                    jsonData.push(rowData)
                }

                const result = await importPlanData(jsonData)
                if (result.success) {
                    setUploadStatus('success')
                    setStatusMessage(result.message)
                } else {
                    throw new Error(result.message)
                }
            } catch (error: any) {
                setUploadStatus('error')
                setStatusMessage(error.message || 'เกิดข้อผิดพลาดในการประมวลผล')
            } finally {
                setIsUploading(false)
            }
        }
        reader.readAsArrayBuffer(file)
    }

    return (
        <div className="min-h-screen bg-[#0B1528] text-white p-6 font-sans">
            <header className="max-w-4xl mx-auto mb-8 border-b border-teal-500/30 pb-6 flex flex-wrap justify-between items-center gap-4">
                <div className="flex items-center gap-4">
                    <div className="relative w-12 h-12">
                        <Image src="/niivaa_SmartSchool.png" alt="NiiVaa Logo" fill className="object-contain" unoptimized />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold text-white tracking-wide">นำเข้าแผนงาน โครงการ และกิจกรรม</h1>
                        <p className="text-xs text-teal-300 tracking-widest font-medium mt-0.5">NiiVaa SmartSchool E-Planning</p>
                    </div>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Link
                        href="/smartschool/planning/tracking"
                        className="flex items-center gap-2 text-teal-200 hover:text-white transition-colors text-xs md:text-sm bg-[#002B49] hover:bg-teal-800 px-4 py-2 rounded-lg border border-teal-500/40"
                    >
                        <ArrowLeft className="w-4 h-4" /> หน้าติดตามแผนงาน
                    </Link>
                    <Link
                        href="/smartschool"
                        className="flex items-center gap-2 text-gray-300 hover:text-white transition-colors text-xs md:text-sm bg-gray-800/70 hover:bg-gray-700 px-4 py-2 rounded-lg border border-gray-600"
                    >
                        กลับหน้าหลัก SmartSchool
                    </Link>
                </div>
            </header>

            <main className="max-w-4xl mx-auto space-y-6">
                <div className="bg-[#002B49]/80 border border-teal-500/60 rounded-2xl p-8 shadow-[0_0_18px_rgba(0,128,128,0.18)]">
                    <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
                        <div className="flex items-start gap-4">
                            <div className="p-3 bg-emerald-500/15 border border-emerald-400/40 rounded-xl text-[#98FB98]">
                                <UploadCloud className="w-6 h-6" />
                            </div>
                            <div>
                                <h2 className="text-lg font-bold text-white mb-1">อัปโหลดข้อมูลแผนปฏิบัติการประจำปี</h2>
                                <p className="text-sm text-gray-300">
                                    รองรับไฟล์ .xlsx, .xls, .csv (แถว 1 หัวคอลัมน์ภาษาอังกฤษ, แถว 2 คำอธิบาย, เริ่มอ่านข้อมูลแถว 3)
                                </p>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={handleDownloadTemplate}
                            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0B1528] hover:bg-teal-900 border border-[#98FB98]/60 text-[#98FB98] text-xs font-bold transition"
                        >
                            <Download className="w-4 h-4" /> ดาวน์โหลดไฟล์แม่แบบ (.xlsx)
                        </button>
                    </div>

                    <div className="border-2 border-dashed border-teal-500/50 hover:border-[#98FB98] bg-[#0B1528] rounded-xl p-10 text-center relative group transition">
                        <input
                            type="file"
                            accept=".xlsx, .xls, .csv"
                            onChange={handleFileChange}
                            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                        />
                        <UploadCloud className="w-12 h-12 text-teal-400/70 group-hover:text-[#98FB98] mx-auto mb-4 transition-colors" />
                        {file ? (
                            <div className="text-[#98FB98] font-bold">เลือกไฟล์แล้ว: {file.name}</div>
                        ) : (
                            <p className="text-gray-300">คลิกที่นี่เพื่อเลือกไฟล์ Excel แผนปฏิบัติการ</p>
                        )}
                    </div>

                    {uploadStatus === 'success' && (
                        <div className="mt-6 bg-emerald-950/70 border border-emerald-400/50 rounded-xl p-4 flex gap-3 text-sm text-[#98FB98]">
                            <CheckCircle2 className="w-5 h-5 shrink-0" />
                            <p>{statusMessage || 'นำเข้าข้อมูลสำเร็จ!'}</p>
                        </div>
                    )}
                    {uploadStatus === 'error' && (
                        <div className="mt-6 bg-red-950/70 border border-red-500/50 rounded-xl p-4 flex gap-3 text-sm text-red-300">
                            <AlertCircle className="w-5 h-5 shrink-0" />
                            <p>{statusMessage}</p>
                        </div>
                    )}

                    <div className="mt-8 flex justify-end">
                        <button
                            type="button"
                            onClick={handleUpload}
                            disabled={!file || isUploading}
                            className="flex items-center gap-2 bg-gradient-to-r from-blue-600 to-[#008080] hover:brightness-110 disabled:opacity-50 text-white px-8 py-3 rounded-xl font-bold shadow-lg transition-all"
                        >
                            {isUploading ? 'กำลังประมวลผลข้อมูล...' : 'ยืนยันการนำเข้าข้อมูล'}
                        </button>
                    </div>
                </div>
            </main>
        </div>
    )
}