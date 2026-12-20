'use client';

import React from 'react';

export type FooterVariant = 'text' | 'bar';

interface PrintPageShellProps {
  children: React.ReactNode;
  variant?: FooterVariant;
  footerNote?: string;
}

export function PrintPageShell({
  children,
  variant = 'text',
  footerNote,
}: PrintPageShellProps) {
  return (
    <>
      <style
        dangerouslySetInnerHTML={{
          __html: `
            @media print {
              html, body {
                background: #ffffff !important;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
              }
              .niivaa-print-footer-fixed {
                position: fixed;
                bottom: 0;
                left: 0;
                right: 0;
                z-index: 50;
              }
            }
          `,
        }}
      />

      {/* โครงตารางกันเนื้อหาหน้าสุดท้ายทับกับฟุตเตอร์ทุกแผ่น */}
      <table className="w-full border-collapse table-fixed">
        <tbody>
          <tr>
            <td className="p-0 align-top">{children}</td>
          </tr>
        </tbody>
        <tfoot className="hidden print:table-footer-group">
          <tr>
            <td className="p-0" style={{ height: variant === 'bar' ? '13mm' : '10mm' }} />
          </tr>
        </tfoot>
      </table>

      {/* Preview บนหน้าจอ */}
      <div className="print:hidden mt-8">
        <BrandFooterBar variant={variant} footerNote={footerNote} />
      </div>

      {/* ตรึงกึ่งกลางล่างทุกแผ่นตอนพิมพ์ */}
      <div className="hidden print:block niivaa-print-footer-fixed">
        <BrandFooterBar variant={variant} footerNote={footerNote} />
      </div>
    </>
  );
}

function BrandFooterBar({
  variant = 'text',
  footerNote,
}: {
  variant?: FooterVariant;
  footerNote?: string;
}) {
  if (variant === 'bar') {
    return (
      <div
        className="w-full py-1.5 px-4 text-center"
        style={{ backgroundColor: '#0a1128', color: '#f8fafc' }}
      >
        <div className="text-[8.5pt] font-bold tracking-[0.14em]">
          POWERED BY NiiVaa SmartEvent . niivaa.com
        </div>
        {footerNote && (
          <div className="text-[6.8pt] text-slate-300 mt-0.5">{footerNote}</div>
        )}
      </div>
    );
  }

  return (
    <div
      className="w-full pt-1.5 pb-0.5 text-center bg-white"
      style={{ borderTop: '1px solid rgba(10, 17, 40, 0.28)' }}
    >
      <div
        className="text-[8.5pt] font-black tracking-[0.14em]"
        style={{ color: '#0a1128' }}
      >
        POWERED BY NiiVaa SmartEvent . niivaa.com
      </div>
      {footerNote && (
        <div className="text-[6.8pt] mt-0.5" style={{ color: '#475569' }}>
          {footerNote}
        </div>
      )}
    </div>
  );
}