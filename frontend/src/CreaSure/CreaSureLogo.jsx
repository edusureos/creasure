import React from 'react';

const logoSizes = {
  sm: 'w-36 h-[4.5rem]',
  md: 'w-44 h-22',
  lg: 'w-56 h-32',
};

export default function CreaSureLogo({ size = 'md', className = '' }) {
  return (
    <div className={`christmas-logo-mark relative flex-shrink-0 rounded-lg bg-[#f4f0e5] shadow-sm ring-1 ring-slate-300/70 ${logoSizes[size] || logoSizes.md} ${className}`}>
      <img
        src="/creasure-technologies-logo.png"
        alt="Creasure Technologies"
        className="h-full w-full object-contain"
      />
    </div>
  );
}
