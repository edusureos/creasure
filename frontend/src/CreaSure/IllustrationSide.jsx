import React from 'react';

/**
 * IllustrationSide Component
 * Left-hand showcase panel with the official CreaSure logo.
 * All extra decorative overlays, badges, and grids have been removed for a clean, minimal look.
 */
export default function IllustrationSide({ className = '' }) {
  return (
    <div
      className={`creasure-login-brand-panel hidden lg:flex items-center justify-center bg-[var(--clay-canvas)] border-r border-slate-100 p-8 xl:p-16 select-none ${className}`}
    >
      <div className="christmas-login-logo w-full max-w-[420px] xl:max-w-[460px] flex items-center justify-center p-6">
        <img
          src="/creasure-technologies-logo.png"
          alt="Creasure Technologies"
          className="w-full h-auto object-contain max-h-[480px]"
        />
      </div>
    </div>
  );
}
