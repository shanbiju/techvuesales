import React from 'react';

interface BrandLogoProps {
  compact?: boolean;
}

/**
 * Temporary text placeholder for the official TechVue company logo.
 * Replace with `<img src="/branding/techvue-logo.png" alt="TechVue" ... />`
 * once the supplied TechVue logo file is placed in `public/branding/`.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({ compact = false }) => {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div
        className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600 font-bold text-white shadow-sm"
        title="Temporary TechVue Logo Placeholder"
      >
        TV
      </div>
      {!compact && (
        <div className="leading-tight">
          <div className="text-base font-bold tracking-tight text-slate-900">TechVue Sales</div>
          <div className="text-[11px] font-medium text-slate-500">Activity &amp; Follow-up Suite</div>
        </div>
      )}
    </div>
  );
};
