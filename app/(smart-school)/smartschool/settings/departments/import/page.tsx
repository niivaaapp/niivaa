'use client'

import { useState } from 'react'
import Link from 'next/link'
import * as XLSX from 'xlsx'
import { ArrowLeft, UploadCloud, FileDown, CheckCircle2, AlertCircle } from 'lucide-react'
import { importDepartmentData } from '../actions'

interface ParsedDeptRow {
    department_id: string
    department_name: string
    subdepartment_id: string
    subdepartment_name: string
    subdepartment_role_id: string
    subdepartment_role_name: string
    doc_prefix: string
}

export default function DepartmentImportPage() {
    const [file, setFile] = useState<File | null>(null)
    const [parsedRows, setParsedRows] = useState<ParsedDeptRow[]>([])
    const [isUploading, setIsUploading] = useState(false)
    const [status, setStatus] = useState<{ type: 'success' | 'error' | null; message: string }>({ type: null, message: '' })

    // สร้างและดาวน์โหลดเทมเพลตตรงตามรูปแบบ School_Structure_Template.xlsx (หัว 2 แถว + ข้อมูลเริ่มแถว 3)
    const handleDownloadTemplate = () => {
        const aoa = [
            ['department_id', 'department_name', 'subdepartment_id', 'subdepartment_name', 'subdepartment_role_id', 'subdepartment_role_name', 'doc_prefix'],
            ['รหัสกลุ่มบริหาร', 'ชื่อกลุ่มบริหาร', 'รหัสงาน/กลุ่มสาระ', 'ชื่องานย่อย (งาน/หรือ กลุ่มสาระฯ)', 'รหัสบทบาทหน้าที่', 'ชื่อบทบาทหน้าที่', 'เลขรหัสงานย่อย'],
            ['D01', 'กลุ่มบริหารวิชาการ', 'S01-01', 'กลุ่มบริหารวิชาการ', 'PS01-01-1', 'รองผู้อำนวยการกลุ่มบริหารวิชาการ', 'วก.01'],
            ['D01', 'กลุ่มบริหารวิชาการ', 'S01-02', 'สำนักงานบริหารวิชาการ', 'PS01-02-2', 'หัวหน้ากลุ่มบริหารวิชาการ', 'วก.02'],
            ['D03', 'กลุ่มบริหารงบประมาณ', 'S03-05', 'งานการเงิน', 'PS03-05-1', 'หัวหน้างานการเงิน', 'งปม.05']
        ]

        const ws = XLSX.utils.aoa_to_sheet(aoa)
        const wb = XLSX.utils.book_new()
        XLSX.utils.book_append_sheet(wb, ws, 'Departments')
        XLSX.writeFile(wb, 'School_Structure_Template.xlsx')
    }

    const parseExcelFile = async (selectedFile: File): Promise<ParsedDeptRow[]> => {
        const buffer = await selectedFile.arrayBuffer()
        const workbook = XLSX.read(buffer, { type: 'array' })
        const sheetName = workbook.SheetNames[0]
        const worksheet = workbook.Sheets[sheetName]

        // อ่านแบบ Array 2 มิติ: แถว 1 (index 0) = ชื่อคอลัมน์, แถว 2 (index 1) = คำอธิบายไทย, แถว 3+ (index >= 2) = ข้อมูลจริง
        const rawMatrix = XLSX.utils.sheet_to_json<any[]>(worksheet, { header: 1, defval: '' })
        if (rawMatrix.length < 3) {
            throw new Error('ไฟล์ต้องมีอย่างน้อย 3 แถว (แถวที่ 1 ชื่อฟิลด์, แถวที่ 2 คำอธิบาย, แถวที่ 3+ ข้อมูล)')
        }

        const headers = (rawMatrix[0] || []).map(h => String(h ?? '').trim())
        const colIdx = (name: string, fallbackIndex: number) => {
            const found = headers.findIndex(h => h.toLowerCase() === name.toLowerCase())
            return found !== -1 ? found : fallbackIndex
        }

        const idxDeptId = colIdx('department_id', 0)
        const idxDeptName = colIdx('department_name', 1)
        const idxSubId = colIdx('subdepartment_id', 2)
        const idxSubName = colIdx('subdepartment_name', 3)
        const idxRoleId = colIdx('subdepartment_role_id', 4)
        const idxRoleName = colIdx('subdepartment_role_name', 5)
        const idxDocPrefix = colIdx('doc_prefix', 6)

        // เริ่มอ่านตั้งแต่แถวที่ 3 (index 2) เป็นต้นไป
        return rawMatrix
            .slice(2)
            .map(row => ({
                department_id: String(row[idxDeptId] ?? '').trim(),
                department_name: String(row[idxDeptName] ?? '').trim(),
                subdepartment_id: String(row[idxSubId] ?? '').trim(),
                subdepartment_name: String(row[idxSubName] ?? '').trim(),
                subdepartment_role_id: String(row[idxRoleId] ?? '').trim(),
                subdepartment_role_name: String(row[idxRoleName] ?? '').trim(),
                doc_prefix: String(row[idxDocPrefix] ?? '').trim()
            }))
            .filter(r => r.department_id !== '' && r.subdepartment_name !== '')
    }

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const selected = e.target.files?.[0]
        if (!selected) return

        setFile(selected)
        setStatus({ type: null, message: '' })

        try {
            const rows = await parseExcelFile(selected)
            setParsedRows(rows)
            if (rows.length === 0) {
                setStatus({ type: 'error', message: 'ไม่พบข้อมูลรายการตั้งแต่แถวที่ 3 เป็นต้นไป' })
            }
        } catch (err: any) {
            setParsedRows([])
            setStatus({ type: 'error', message: err.message || 'ไม่สามารถอ่านไฟล์ Excel ได้' })
        }
    }

    const handleUpload = async () => {
        if (!file) return setStatus({ type: 'error', message: 'กรุณาเลือกไฟล์ Excel' })
        if (parsedRows.length === 0) return setStatus({ type: 'error', message: 'ไม่มีข้อมูลที่พร้อมนำเข้า' })

        setIsUploading(true)
        setStatus({ type: null, message: '' })

        try {
            const result = await importDepartmentData(parsedRows)
            if (result.success) {
                setStatus({ type: 'success', message: result.message })
                setFile(null)
                setParsedRows([])
            } else {
                setStatus({ type: 'error', message: result.message })
            }
        } catch (error: any) {
            setStatus({ type: 'error', message: 'เกิดข้อผิดพลาดในการนำเข้าข้อมูล: ' + error.message })
        } finally {
            setIsUploading(false)
        }
    }

    return (
        <div className="p-6 md:p-8 max-w-5xl mx-auto w-full font-sans text-white">
            <header className="mb-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-[#0D9488]/30 pb-6">
                <div>
                    <h1 className="text-2xl font-bold text-white tracking-wide">ตั้งค่าโครงสร้างหน่วยงาน</h1>
                    <p className="text-xs text-[#0D9488] tracking-widest font-medium mt-0.5">Department Structure Import</p>
                </div>
                <Link href="/smartschool/settings" className="flex items-center gap-2 text-gray-400 hover:text-white transition-colors text-sm bg-gray-800/50 hover:bg-gray-800 px-4 py-2 rounded-lg border border-gray-700">
                    <ArrowLeft className="w-4 h-4" /> กลับหน้าตั้งค่า
                </Link>
            </header>

            <div className="bg-[#111A2E] border border-gray-800 rounded-2xl p-6 md:p-8 shadow-lg relative overflow-hidden">
                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-teal-500 to-[#0D9488]"></div>

                <div className="mb-6 p-4 bg-teal-500/10 border border-teal-500/30 rounded-xl">
                    <h2 className="text-lg font-bold text-teal-400 mb-2">คำแนะนำการนำเข้าข้อมูล</h2>
                    <ul className="list-disc list-inside text-sm text-gray-300 space-y-1">
                        <li>แถวที่ 1 เป็นชื่อคอลัมน์ระบบ (รวมถึง <code className="text-amber-300">doc_prefix</code>), แถวที่ 2 เป็นคำอธิบายภาษาไทย</li>
                        <li>ระบบจะเริ่มนำเข้าข้อมูลจริงตั้งแต่ <strong>แถวที่ 3</strong> เป็นต้นไป (หากช่อง <code>doc_prefix</code> ว่าง ระบบจะสร้างให้อัตโนมัติจากรหัสงานย่อย)</li>
                    </ul>
                    <button onClick={handleDownloadTemplate} className="mt-4 flex items-center gap-2 bg-gray-800 hover:bg-gray-700 text-teal-400 px-4 py-2 rounded-lg text-sm transition-colors border border-gray-700">
                        <FileDown className="w-4 h-4" /> ดาวน์โหลดเทมเพลต (School_Structure_Template)
                    </button>
                </div>

                <div className="border-2 border-dashed border-gray-700 rounded-xl p-8 text-center hover:border-teal-500/50 transition-colors">
                    <input type="file" id="file-upload" accept=".xlsx, .xls" onChange={handleFileChange} className="hidden" />
                    <label htmlFor="file-upload" className="cursor-pointer flex flex-col items-center gap-3">
                        <UploadCloud className="w-10 h-10 text-gray-400" />
                        <span className="text-gray-300 font-medium">คลิกเพื่อเลือกไฟล์ Excel</span>
                        {file && <span className="text-teal-400 text-sm mt-2 font-medium bg-teal-500/10 px-3 py-1 rounded-full">{file.name} ({parsedRows.length} รายการ)</span>}
                    </label>
                </div>

                {parsedRows.length > 0 && (
                    <div className="mt-6 bg-[#0B1528] border border-gray-700 rounded-xl overflow-hidden">
                        <div className="px-4 py-2.5 bg-gray-800/80 text-xs font-bold text-teal-300 flex justify-between">
                            <span>ตัวอย่างข้อมูลที่จะนำเข้า (เริ่มจากแถวที่ 3 — แสดง 5 แถวแรก จากทั้งหมด {parsedRows.length} รายการ)</span>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                                <thead className="bg-gray-900 text-gray-400 border-b border-gray-700">
                                    <tr>
                                        <th className="p-2.5">department_id</th>
                                        <th className="p-2.5">department_name</th>
                                        <th className="p-2.5">subdepartment_id</th>
                                        <th className="p-2.5">subdepartment_name</th>
                                        <th className="p-2.5">subdepartment_role_id</th>
                                        <th className="p-2.5">subdepartment_role_name</th>
                                        <th className="p-2.5 text-amber-300">doc_prefix</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-800">
                                    {parsedRows.slice(0, 5).map((r, i) => (
                                        <tr key={i} className="text-gray-200">
                                            <td className="p-2.5 font-mono">{r.department_id}</td>
                                            <td className="p-2.5">{r.department_name}</td>
                                            <td className="p-2.5 font-mono text-teal-300">{r.subdepartment_id}</td>
                                            <td className="p-2.5">{r.subdepartment_name}</td>
                                            <td className="p-2.5 font-mono">{r.subdepartment_role_id}</td>
                                            <td className="p-2.5">{r.subdepartment_role_name}</td>
                                            <td className="p-2.5 font-bold text-amber-300">{r.doc_prefix || '(สร้างอัตโนมัติ)'}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {status.type === 'success' && (
                    <div className="mt-6 bg-[#10B981]/10 border border-[#10B981]/30 rounded-xl p-4 flex gap-3 text-sm text-[#10B981]">
                        <CheckCircle2 className="w-5 h-5 shrink-0" /> <p>{status.message}</p>
                    </div>
                )}
                {status.type === 'error' && (
                    <div className="mt-6 bg-red-500/10 border border-red-500/30 rounded-xl p-4 flex gap-3 text-sm text-red-400">
                        <AlertCircle className="w-5 h-5 shrink-0" /> <p>{status.message}</p>
                    </div>
                )}

                <div className="mt-8 flex justify-end">
                    <button onClick={handleUpload} disabled={!file || parsedRows.length === 0 || isUploading} className="flex items-center gap-2 bg-gradient-to-r from-teal-600 to-emerald-600 disabled:opacity-50 text-white px-8 py-3 rounded-xl font-bold shadow-lg transition-all">
                        <UploadCloud className="w-5 h-5" />
                        {isUploading ? 'กำลังอัปโหลด...' : 'อัปโหลดไฟล์'}
                    </button>
                </div>
            </div>
        </div>
    )
}