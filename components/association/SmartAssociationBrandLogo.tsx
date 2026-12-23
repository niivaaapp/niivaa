// components/association/SmartAssociationBrandLogo.tsx
interface SmartAssociationBrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showSubtitle?: boolean;
  src?: string;
}

export function SmartAssociationBrandLogo({
  size = 'md',
  showSubtitle = true,
  src = '/niivaa_smartassociation_logo.jpeg',
}: SmartAssociationBrandLogoProps) {
  const heightClass =
    size === 'lg'
      ? 'max-h-12 sm:max-h-14'
      : size === 'sm'
      ? 'max-h-7 sm:max-h-8'
      : 'max-h-9 sm:max-h-11';

  return (
    <div className="inline-flex max-w-full flex-col items-start gap-1 select-none">
      <div
        className={[
          'inline-flex max-w-full items-center overflow-hidden rounded-xl',
          'border border-cyan-400/25 bg-[#002A45] px-2.5 py-1.5',
          'shadow-[0_0_20px_rgba(34,211,238,0.18)]',
        ].join(' ')}
      >
        <img
          src={src}
          alt="NiiVaa SmartAssociation"
          className={`${heightClass} w-auto max-w-full object-contain`}
        />
      </div>
      {showSubtitle && (
        <p className="pl-0.5 text-[11px] font-medium text-cyan-200/80">
          แพลตฟอร์มบริหารสมาคมและชมรมอัจฉริยะ (Multi-Tenant)
        </p>
      )}
    </div>
  );
}