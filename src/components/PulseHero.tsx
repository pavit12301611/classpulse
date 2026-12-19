import { useEffect, useRef, useState } from 'react';
import { useDataSaver } from '../lib/dataSaver';

/**
 * "The Pulse" — Canvas 2D hero per docs/DESIGN.md
 * - Copper Catmull-Rom line with 2 sine harmonics (A1=6px, A2=3px)
 * - Gold traveling heartbeat spike (18px * exp(-((x - v*t mod W)^2) / (2*28^2)), v=90px/s)
 * - Story beats: τ 0–0.3 grow, τ 0.3–1.2 spike crosses, τ 2.0+ idle + pointer proximity
 * - Single rAF clock, DPR <= 2, IntersectionObserver + document.hidden pause
 * - Auto-degrades to tier 1 if 30-frame avg > 14ms; tier 2 static on data saver / reduced motion
 */
export function PulseHeroCanvas({ scrolled = false }: { scrolled?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef<{ x: number; y: number; active: boolean; boost: number }>({
    x: -999,
    y: 0,
    active: false,
    boost: 0,
  });
  const dataSaver = useDataSaver();
  const [staticFallback, setStaticFallback] = useState(false);

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || dataSaver.active) {
      setStaticFallback(true);
      return;
    }
    setStaticFallback(false);

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setStaticFallback(true);
      return;
    }

    let rafId = 0;
    let visible = true;
    let tier: 0 | 1 | 2 = 0;
    let startTime = performance.now();
    let frameTimes: number[] = [];
    let lastFrame = startTime;
    let width = 0;
    let height = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      width = Math.max(240, Math.round(rect.width));
      height = Math.max(96, Math.round(rect.height));
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawStatic = () => {
      const style = getComputedStyle(document.documentElement);
      const copper = style.getPropertyValue('--cp-copper').trim() || '#C0714C';
      const gold = style.getPropertyValue('--cp-gold').trim() || '#D9A94E';
      ctx.clearRect(0, 0, width, height);
      const midY = height * 0.56;
      ctx.beginPath();
      ctx.moveTo(0, midY);
      ctx.lineTo(width, midY);
      ctx.strokeStyle = copper;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(width * 0.62, midY, 6, 0, Math.PI * 2);
      ctx.fillStyle = gold;
      ctx.fill();
    };

    const render = (now: number) => {
      if (!visible || document.hidden || tier === 2) {
        rafId = 0;
        return;
      }

      const dt = now - lastFrame;
      lastFrame = now;
      if (dt > 0 && dt < 200) {
        frameTimes.push(dt);
        if (frameTimes.length > 30) {
          frameTimes.shift();
          const avg = frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length;
          if (avg > 14 && tier === 0) {
            tier = 1;
            frameTimes = [];
          } else if (avg > 18 && tier === 1) {
            tier = 2;
            drawStatic();
            setStaticFallback(true);
            return;
          }
        }
      }

      const tau = (now - startTime) / 1000;
      const style = getComputedStyle(document.documentElement);
      const copper = style.getPropertyValue('--cp-copper').trim() || '#C0714C';
      const gold = style.getPropertyValue('--cp-gold').trim() || '#D9A94E';

      // Pointer ease-out boost lerp 0.12/frame
      const targetBoost = pointerRef.current.active ? 1 : 0;
      pointerRef.current.boost += (targetBoost - pointerRef.current.boost) * 0.12;

      const midY = height * 0.56;
      const scrollScale = scrolled ? 0.4 : 1;
      const growFrac = tau < 0.3 ? Math.max(0.05, tau / 0.3) : 1;
      const maxX = width * growFrac;
      const spikeSpeed = tier === 1 ? 45 : 90;
      const spikeActive = tau >= 0.3;
      const spikeCenter = spikeActive ? ((tau - 0.3) * spikeSpeed) % (width + 120) - 60 : -999;

      const step = 8;
      const pts: { x: number; y: number }[] = [];
      for (let x = 0; x <= maxX; x += step) {
        const xRad = x * 0.02;
        const h1 = 6 * Math.sin(0.9 * xRad + tau * 1.1);
        const h2 = tier === 1 ? 0 : 3 * Math.sin(2.3 * xRad - tau * 0.7);
        const distPtr = Math.abs(x - pointerRef.current.x);
        const ptrMult = distPtr < 120 ? 1 + (1 - distPtr / 120) * pointerRef.current.boost : 1;
        const dxSpike = x - spikeCenter;
        const spike = spikeActive ? 18 * Math.exp(-(dxSpike * dxSpike) / (2 * 28 * 28)) : 0;
        const y = midY + (h1 + h2) * scrollScale * ptrMult - spike * scrollScale;
        pts.push({ x, y });
      }

      ctx.clearRect(0, 0, width, height);

      if (pts.length >= 2) {
        // Subtle horizon baseline
        ctx.beginPath();
        ctx.moveTo(0, midY);
        ctx.lineTo(width, midY);
        ctx.strokeStyle = 'rgba(217, 169, 78, 0.22)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Smooth Catmull-Rom copper pulse line
        ctx.beginPath();
        ctx.moveTo(pts[0]!.x, pts[0]!.y);
        for (let i = 0; i < pts.length - 1; i++) {
          const p0 = pts[Math.max(0, i - 1)]!;
          const p1 = pts[i]!;
          const p2 = pts[i + 1]!;
          const p3 = pts[Math.min(pts.length - 1, i + 2)]!;
          const cp1x = p1.x + (p2.x - p0.x) / 6;
          const cp1y = p1.y + (p2.y - p0.y) / 6;
          const cp2x = p2.x - (p3.x - p1.x) / 6;
          const cp2y = p2.y - (p3.y - p1.y) / 6;
          ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, p2.x, p2.y);
        }

        const grad = ctx.createLinearGradient(0, 0, Math.max(20, maxX), 0);
        grad.addColorStop(0, copper);
        grad.addColorStop(Math.max(0, 0.94), copper);
        grad.addColorStop(1, tau < 0.3 ? 'rgba(192,113,76,0.08)' : copper);

        ctx.strokeStyle = grad;
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();

        // Gold heartbeat dot traveling the spike peak
        if (spikeActive && spikeCenter >= 0 && spikeCenter <= maxX) {
          const sxRad = spikeCenter * 0.02;
          const sy =
            midY +
            (6 * Math.sin(0.9 * sxRad + tau * 1.1) +
              (tier === 1 ? 0 : 3 * Math.sin(2.3 * sxRad - tau * 0.7))) *
              scrollScale -
            18 * scrollScale;
          ctx.beginPath();
          ctx.arc(spikeCenter, sy, 9, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(217, 169, 78, 0.25)';
          ctx.fill();

          ctx.beginPath();
          ctx.arc(spikeCenter, sy, 4.2, 0, Math.PI * 2);
          ctx.fillStyle = gold;
          ctx.fill();
        }
      }

      rafId = requestAnimationFrame(render);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const io = new IntersectionObserver(
      (entries) => {
        visible = Boolean(entries[0]?.isIntersecting);
        if (visible && !rafId && !document.hidden) {
          lastFrame = performance.now();
          rafId = requestAnimationFrame(render);
        }
      },
      { threshold: 0.05 },
    );
    io.observe(canvas);

    const onVisibility = () => {
      if (!document.hidden && visible && !rafId) {
        lastFrame = performance.now();
        rafId = requestAnimationFrame(render);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    rafId = requestAnimationFrame(render);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [dataSaver.active, scrolled]);

  if (staticFallback) {
    return (
      <div className="relative flex h-24 w-full items-center" aria-hidden="true">
        <div className="h-[2.5px] w-full rounded-full" style={{ background: 'var(--cp-copper)' }} />
        <span
          className="absolute left-[62%] h-3.5 w-3.5 -translate-x-1/2 rounded-full"
          style={{ background: 'var(--cp-gold)', boxShadow: '0 0 0 5px rgba(217,169,78,0.22)' }}
        />
      </div>
    );
  }

  return (
    <canvas
      ref={canvasRef}
      className="h-24 w-full select-none sm:h-28"
      aria-hidden="true"
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        pointerRef.current.x = e.clientX - rect.left;
        pointerRef.current.y = e.clientY - rect.top;
        pointerRef.current.active = true;
      }}
      onPointerLeave={() => {
        pointerRef.current.active = false;
      }}
    />
  );
}
