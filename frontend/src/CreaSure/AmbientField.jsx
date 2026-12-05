import { useEffect, useRef } from 'react';
import './ambient-field.css';

export default function AmbientField() {
  const fieldRef = useRef(null);

  useEffect(() => {
    const field = fieldRef.current;
    if (!field || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;

    const particles = Array.from(field.querySelectorAll('span'));
    let frameId = 0;

    const updateParticleOffsets = () => {
      frameId = 0;
      const scrollY = window.scrollY;

      particles.forEach((particle, index) => {
        const phase = index * 0.71;
        const rate = 0.0045 + (index % 6) * 0.00045;
        const amplitude = index < 18 ? 26 : 44;
        const offset = (Math.sin(scrollY * rate + phase) - Math.sin(phase)) * amplitude;
        particle.style.setProperty('--ct-scroll-offset', `${offset.toFixed(2)}px`);
      });
    };

    const handleScroll = () => {
      if (!frameId) frameId = window.requestAnimationFrame(updateParticleOffsets);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    updateParticleOffsets();

    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (frameId) window.cancelAnimationFrame(frameId);
    };
  }, []);

  return (
    <div ref={fieldRef} className="ct-ambient-field" aria-hidden="true">
      {Array.from({ length: 18 }, (_, index) => <span key={`star-${index}`} className={`ct-ambient-star ct-ambient-star-${index + 1}`} />)}
      {Array.from({ length: 6 }, (_, index) => <span key={`orb-${index}`} className={`ct-ambient-orb ct-ambient-orb-${index + 1}`} />)}
    </div>
  );
}
