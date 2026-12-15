// utils/excelTemplate.ts
import * as XLSX from 'xlsx'

export interface TemplateSheetSpec {
    sheetName: string
    rows: Record<string, string | number>[]
    colWidths?: number[]
}

export function downloadExcelTemplate(fileName: string, sheets: TemplateSheetSpec[]) {
    const wb = XLSX.utils.book_new()

    sheets.forEach(sheet => {
        const ws = XLSX.utils.json_to_sheet(sheet.rows)

        // กำหนดความกว้างคอลัมน์อัตโนมัติป้องกันตัวอักษรภาษาไทยถูกตัด
        const headers = Object.keys(sheet.rows[0] || {})
        ws['!cols'] = headers.map((h, idx) => ({
            wch: sheet.colWidths?.[idx] || Math.max(h.length + 6, 16)
        }))

        XLSX.utils.book_append_sheet(wb, ws, sheet.sheetName.slice(0, 31))
    })

    const safeName = fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`
    XLSX.writeFile(wb, safeName)
}