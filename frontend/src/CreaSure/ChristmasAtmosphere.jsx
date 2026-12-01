import { useEffect, useRef } from 'react';
import './christmas-theme.css';

// Set VITE_CHRISTMAS_THEME=false in the frontend environment to disable the seasonal layer.
const enabled = import.meta.env.VITE_CHRISTMAS_THEME !== 'false';

function createSnowflake(width, height) {
  const depth = Math.random();
  return {
    x: Math.random() * width,
    y: Math.random() * height,
    radius: 0.65 + depth * 2.15,
    depth,
    speed: 0.16 + depth * 0.48,
    drift: (Math.random() - 0.5) * 0.2,
    phase: Math.random() * Math.PI * 2,
    rotation: Math.random() * Math.PI * 2,
    rotationSpeed: (Math.random() - 0.5) * 0.012,
    blur: depth > 0.82 ? 0.65 : 0,
    flake: depth > 0.7 && Math.random() > 0.58,
  };
}

export default function ChristmasAtmosphere({ children, seasonal = true, theme = 'light' }) {
  const canvasRef = useRef(null);
  const dotsCanvasRef = useRef(null);

  useEffect(() => {
    const canvas = dotsCanvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return undefined;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const spacing = 14;
    const dotRadius = 0.75;
    const fieldRadius = 170;
    const maxPull = 17;
    let pixelRatio = 1;
    let width = 0;
    let height = 0;
    let frameId = 0;
    let targetX = 0;
    let targetY = 0;
    let cursorX = 0;
    let cursorY = 0;
    let pointerActive = false;
    let lastField = null;

    function drawDotsInArea(left, top, right, bottom) {
      const startX = spacing / 2 + Math.ceil((left - spacing / 2) / spacing) * spacing;
      const startY = spacing / 2 + Math.ceil((top - spacing / 2) / spacing) * spacing;
      context.beginPath();
      for (let x = startX; x <= right; x += spacing) {
        for (let y = startY; y <= bottom; y += spacing) {
          context.moveTo(x + dotRadius, y);
          context.arc(x, y, dotRadius, 0, Math.PI * 2);
        }
      }
      context.fillStyle = theme === 'dark' ? 'rgba(151, 190, 222, 0.24)' : 'rgba(16, 18, 22, 0.3)';
      context.fill();
    }

    function restoreField(point) {
      if (!point) return;
      const extent = fieldRadius + maxPull + dotRadius + 1;
      const left = point.x - extent;
      const top = point.y - extent;
      const size = extent * 2;
      context.clearRect(left, top, size, size);
      drawDotsInArea(left, top, left + size, top + size);
    }

    function drawMagneticField(x, y) {
      restoreField(lastField);

      const extent = fieldRadius + maxPull + dotRadius + 1;
      const left = x - extent;
      const top = y - extent;
      const size = extent * 2;
      context.clearRect(left, top, size, size);
      drawDotsInArea(left, top, left + size, top + size);

      context.save();
      context.globalCompositeOperation = 'destination-out';
      context.beginPath();
      context.arc(x, y, fieldRadius + maxPull, 0, Math.PI * 2);
      context.fill();
      context.restore();

      const fieldGlow = context.createRadialGradient(x, y, 0, x, y, fieldRadius);
      fieldGlow.addColorStop(0, theme === 'dark' ? 'rgba(56, 189, 248, 0.09)' : 'rgba(20, 121, 177, 0.055)');
      fieldGlow.addColorStop(1, theme === 'dark' ? 'rgba(56, 189, 248, 0)' : 'rgba(20, 121, 177, 0)');
      context.fillStyle = fieldGlow;
      context.beginPath();
      context.arc(x, y, fieldRadius, 0, Math.PI * 2);
      context.fill();

      const startX = spacing / 2 + Math.ceil((left - spacing / 2) / spacing) * spacing;
      const startY = spacing / 2 + Math.ceil((top - spacing / 2) / spacing) * spacing;
      context.beginPath();
      const coreDots = [];
      for (let dotX = startX; dotX <= left + size; dotX += spacing) {
        for (let dotY = startY; dotY <= top + size; dotY += spacing) {
          const dx = x - dotX;
          const dy = y - dotY;
          const distance = Math.hypot(dx, dy);
          if (distance > fieldRadius + maxPull) continue;

          let movedX = dotX;
          let movedY = dotY;
          let proximity = 0;
          if (distance > 0 && distance < fieldRadius) {
            proximity = 1 - distance / fieldRadius;
            const pull = (proximity ** 1.35) * maxPull;
            movedX += (dx / distance) * pull;
            movedY += (dy / distance) * pull;
          }
          const radius = dotRadius + proximity * 0.45;
          context.moveTo(movedX + radius, movedY);
          context.arc(movedX, movedY, radius, 0, Math.PI * 2);
          if (proximity > 0.55) coreDots.push({ x: movedX, y: movedY, radius });
        }
      }
      context.fillStyle = theme === 'dark' ? 'rgba(183, 213, 237, 0.3)' : 'rgba(69, 78, 91, 0.3)';
      context.fill();
      context.beginPath();
      coreDots.forEach(({ x: dotX, y: dotY, radius }) => {
        const emphasizedRadius = radius + 0.2;
        context.moveTo(dotX + emphasizedRadius, dotY);
        context.arc(dotX, dotY, emphasizedRadius, 0, Math.PI * 2);
      });
      context.fillStyle = theme === 'dark' ? 'rgba(213, 234, 250, 0.42)' : 'rgba(69, 78, 91, 0.42)';
      context.fill();
      lastField = { x, y };
    }

    function resize() {
      pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      context.clearRect(0, 0, width, height);
      drawDotsInArea(0, 0, width, height);
      lastField = null;
      if (pointerActive) scheduleFrame();
    }

    function animate() {
      const deltaX = targetX - cursorX;
      const deltaY = targetY - cursorY;
      cursorX += deltaX * 0.24;
      cursorY += deltaY * 0.24;
      drawMagneticField(cursorX, cursorY);

      if (Math.abs(deltaX) > 0.25 || Math.abs(deltaY) > 0.25) {
        frameId = window.requestAnimationFrame(animate);
      } else {
        cursorX = targetX;
        cursorY = targetY;
        drawMagneticField(cursorX, cursorY);
        frameId = 0;
      }
    }

    function scheduleFrame() {
      if (!frameId) frameId = window.requestAnimationFrame(animate);
    }

    function movePointer(event) {
      if (event.pointerType === 'touch') return;
      targetX = event.clientX;
      targetY = event.clientY;
      if (!pointerActive) {
        cursorX = targetX;
        cursorY = targetY;
        pointerActive = true;
      }
      scheduleFrame();
    }

    function releasePointer() {
      pointerActive = false;
      if (frameId) window.cancelAnimationFrame(frameId);
      frameId = 0;
      restoreField(lastField);
      lastField = null;
    }

    resize();
    window.addEventListener('resize', resize, { passive: true });
    if (!reduceMotion) {
      window.addEventListener('pointermove', movePointer, { passive: true });
      window.addEventListener('blur', releasePointer);
    }
    document.documentElement.addEventListener('pointerleave', releasePointer);
    return () => {
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', movePointer);
      window.removeEventListener('blur', releasePointer);
      document.documentElement.removeEventListener('pointerleave', releasePointer);
      if (frameId) window.cancelAnimationFrame(frameId);
    };
  }, [theme]);

  useEffect(() => {
    if (!seasonal || !enabled) return undefined;
    document.body.classList.add('christmas-enabled');

    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) {
      return () => document.body.classList.remove('christmas-enabled');
    }

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = 0;
    let height = 0;
    let flakes = [];
    let frameId = 0;
    let previousFrame = 0;

    function resize() {
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      flakes = Array.from(
        { length: Math.min(54, Math.max(20, Math.round((width * height) / 30000))) },
        () => createSnowflake(width, height),
      );
      draw(0, false);
    }

    function draw(timestamp, animate = true) {
      context.clearRect(0, 0, width, height);
      const delta = Math.min((timestamp - previousFrame) || 16, 40) / 16;
      previousFrame = timestamp;

      flakes.forEach((flake) => {
        if (animate) {
          flake.phase += 0.008 * delta;
          flake.y += flake.speed * delta;
          flake.x += (flake.drift + Math.sin(flake.phase) * 0.16) * delta;
          flake.rotation += flake.rotationSpeed * delta;
          if (flake.y > height + 8) {
            flake.y = -8;
            flake.x = Math.random() * width;
          }
          if (flake.x < -8) flake.x = width + 8;
          if (flake.x > width + 8) flake.x = -8;
        }

        context.save();
        context.translate(flake.x, flake.y);
        context.rotate(flake.rotation);
        context.globalAlpha = 0.2 + flake.depth * 0.46;
        context.filter = flake.blur ? `blur(${flake.blur}px)` : 'none';
        context.shadowColor = 'rgba(48, 105, 144, 0.42)';
        context.shadowBlur = flake.depth > 0.68 ? 5 : 1;
        const snowGlow = context.createRadialGradient(
          -flake.radius * 0.3,
          -flake.radius * 0.35,
          0,
          0,
          0,
          flake.radius * 1.4,
        );
        snowGlow.addColorStop(0, 'rgba(53, 105, 142, 0.78)');
        snowGlow.addColorStop(0.58, 'rgba(91, 145, 178, 0.55)');
        snowGlow.addColorStop(1, 'rgba(125, 169, 193, 0)');
        context.fillStyle = snowGlow;
        context.beginPath();
        context.arc(0, 0, flake.radius, 0, Math.PI * 2);
        context.fill();

        if (flake.flake) {
          context.lineWidth = 0.55;
          context.strokeStyle = 'rgba(53, 105, 142, 0.62)';
          context.beginPath();
          context.moveTo(-flake.radius * 1.7, 0);
          context.lineTo(flake.radius * 1.7, 0);
          context.moveTo(0, -flake.radius * 1.7);
          context.lineTo(0, flake.radius * 1.7);
          context.stroke();
        }
        context.restore();
      });
    }

    function animate(timestamp) {
      if (timestamp - previousFrame >= 30) draw(timestamp);
      frameId = window.requestAnimationFrame(animate);
    }

    resize();
    window.addEventListener('resize', resize, { passive: true });
    if (!reduceMotion) frameId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener('resize', resize);
      document.body.classList.remove('christmas-enabled');
    };
  }, [seasonal]);

  return (
    <>
      <canvas ref={dotsCanvasRef} className="magnetic-dot-canvas" aria-hidden="true" />
      {seasonal && enabled && <canvas ref={canvasRef} className="christmas-snowfall" aria-hidden="true" />}
      {children}
    </>
  );
}
