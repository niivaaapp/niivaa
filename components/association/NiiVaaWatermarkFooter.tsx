// components/association/NiiVaaWatermarkFooter.tsx
export function NiiVaaWatermarkFooter({ printMode = false }: { printMode?: boolean }) {
  return (
    <footer
      className={
        printMode
          ? 'mt-8 border-t border-slate-300 pt-3 text-center'
          : 'mt-10 flex justify-center pb-6 pt-2'
      }
    >
      <div
        className={
          printMode
            ? 'text-[10px] font-bold tracking-[0.14em] text-[#0a1128]'
            : 'rounded-full border border-slate-200/80 bg-white/95 px-5 py-1.5 text-[11px] font-bold tracking-[0.12em] text-[#0a1128] shadow-sm'
        }
      >
        POWERED BY NiiVaa SmartAssociation - niivaa.com
      </div>
    </footer>
  );
}