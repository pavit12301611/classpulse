import { useEffect, useRef } from 'react';
import type { ThemeMode } from '../types';

/**
 * Lightweight 2D Canvas inspired by Ambrel (motionsites.ai/design/energy-fibres).
 * Renders delicate flowing golden energy filaments with travelling light nodes.
 * Zero WebGL dependencies, ~1.5 KB gzipped, strictly respects prefers-reduced-motion.
 */
export function EnergyFibres({ theme }: { theme: ThemeMode }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    let rafId = 0;
    let width = 0;
    let height = 0;

    const fibres = Array.from({ length: 10 }, (_, i) => ({
      offset: (i / 9) * 2 - 1, // -1 .. 1 spread
      phase: i * 0.65,
      speed: 0.22 + (i % 4) * 0.08,
      pulseOffset: (i * 0.19) % 1,
      width: i % 3 === 0 ? 1.5 : 0.9,
    }));

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const cubicPoint = (t: number, x0: number, y0: number, cx1: number, cy1: number, cx2: number, cy2: number, x1: number, y1: number) => {
      const mt = 1 - t;
      return {
        x: mt * mt * mt * x0 + 3 * mt * mt * t * cx1 + 3 * mt * t * t * cx2 + t * t * t * x1,
        y: mt * mt * mt * y0 + 3 * mt * mt * t * cy1 + 3 * mt * t * t * cy2 + t * t * t * y1,
      };
    };

    const draw = (timeSec: number) => {
      ctx.clearRect(0, 0, width, height);
      const isDark = theme === 'dark';
      const baseAlpha = isDark ? 0.24 : 0.2;
      const pulseColor = isDark ? 'rgba(255, 224, 138, 0.95)' : 'rgba(184, 114, 18, 0.78)';
      const lineRgb = isDark ? '245, 185, 66' : '183, 121, 31';

      fibres.forEach((f) => {
        const sway = Math.sin(timeSec * f.speed + f.phase) * 26;
        const x0 = -width * 0.08;
        const y0 = height * (0.5 + f.offset * 0.34);
        const cx1 = width * 0.32;
        const cy1 = height * (0.28 + f.offset * 0.22) + sway;
        const cx2 = width * 0.68;
        const cy2 = height * (0.72 + f.offset * 0.18) - sway;
        const x1 = width * 1.08;
        const y1 = height * (0.46 + f.offset * 0.38);

        const grad = ctx.createLinearGradient(0, 0, width, 0);
        grad.addColorStop(0, `rgba(${lineRgb}, 0)`);
        grad.addColorStop(0.28, `rgba(${lineRgb}, ${baseAlpha})`);
        grad.addColorStop(0.72, `rgba(${lineRgb}, ${baseAlpha * 1.1})`);
        grad.addColorStop(1, `rgba(${lineRgb}, 0)`);

        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.bezierCurveTo(cx1, cy1, cx2, cy2, x1, y1);
        ctx.strokeStyle = grad;
        ctx.lineWidth = f.width;
        ctx.stroke();

        // Travelling luminous energy node
        const pT = prefersReduced ? 0.45 : (timeSec * (0.11 + f.speed * 0.18) + f.pulseOffset) % 1;
        const pt = cubicPoint(pT, x0, y0, cx1, cy1, cx2, cy2, x1, y1);
        const glow = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, isDark ? 16 : 12);
        glow.addColorStop(0, pulseColor);
        glow.addColorStop(1, `rgba(${lineRgb}, 0)`);

        ctx.beginPath();
        ctx.arc(pt.x, pt.y, isDark ? 16 : 12, 0, Math.PI * 2);
        ctx.fillStyle = glow;
        ctx.fill();
      });

      if (!prefersReduced) {
        rafId = window.requestAnimationFrame((ms) => draw(ms * 0.001));
      }
    };

    resize();
    draw(0);
    window.addEventListener('resize', resize, { passive: true });
    return () => {
      window.removeEventListener('resize', resize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [theme]);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden="true"
    />
  );
}
