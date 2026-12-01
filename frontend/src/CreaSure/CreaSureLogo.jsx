import React from 'react';

const logoSizes = {
  sm: 'w-32 h-16',
  md: 'w-40 h-20',
  lg: 'w-52 h-28',
};

export default function CreaSureLogo({ size = 'md', className = '' }) {
  return (
    <div className={`christmas-logo-mark relative flex-shrink-0 ${logoSizes[size] || logoSizes.md} ${className}`}>
      <img
        src="/creasure-technologies-logo.png"
        alt="Creasure Technologies"
        className="h-full w-full object-contain"
      />
    </div>
  );
}
