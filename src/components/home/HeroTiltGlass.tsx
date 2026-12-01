'use client';

import React, { useCallback, useEffect, useRef } from 'react';
import { normaliseTilt } from '@/lib/tilt';
import { cn } from '@/lib/utils';

/**
 * Interactive glass card with a smooth ±5° mouse tilt and a holographic glare
 * that follows the cursor.
 *
 * Pointer math is written straight to the DOM inside a requestAnimationFrame
 * lerp, so moving the mouse never re-renders React (and never disturbs the
 * links inside). Tilt is disabled entirely for touch/coarse pointers and for
 * visitors who prefer reduced motion — the glass backing stays either way.
 */
export function HeroTiltGlass({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const glareRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<number | null>(null);
  const target = useRef({ x: 0, y: 0 });
  const current = useRef({ x: 0, y: 0 });
  const glareTarget = useRef({ x: 50, y: 50, opacity: 0 });
  const glareCurrent = useRef({ x: 50, y: 50, opacity: 0 });

  const canTilt = useCallback(() => {
    if (typeof window === 'undefined') return false;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  }, []);

  const stopLoop = useCallback(() => {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
  }, []);

  const tick = useCallback(() => {
    frameRef.current = null;

    const card = cardRef.current;
    if (!card) return;

    const t = target.current;
    const c = current.current;
    const gt = glareTarget.current;
    const gc = glareCurrent.current;

    c.x += (t.x - c.x) * 0.12;
    c.y += (t.y - c.y) * 0.12;
    gc.x += (gt.x - gc.x) * 0.18;
    gc.y += (gt.y - gc.y) * 0.18;
    gc.opacity += (gt.opacity - gc.opacity) * 0.15;

    const { rotateX, rotateY } = normaliseTilt(c.x, c.y, 5);
    card.style.transform = `rotateX(${rotateX.toFixed(3)}deg) rotateY(${rotateY.toFixed(3)}deg)`;

    if (glareRef.current) {
      glareRef.current.style.setProperty('--gx', `${gc.x.toFixed(2)}%`);
      glareRef.current.style.setProperty('--gy', `${gc.y.toFixed(2)}%`);
      glareRef.current.style.opacity = gc.opacity.toFixed(3);
    }

    const settled =
      Math.abs(t.x - c.x) < 0.001 &&
      Math.abs(t.y - c.y) < 0.001 &&
      Math.abs(gt.opacity - gc.opacity) < 0.005;

    if (settled) return;
    frameRef.current = requestAnimationFrame(tick);
  }, []);

  const startLoop = useCallback(() => {
    if (frameRef.current === null) frameRef.current = requestAnimationFrame(tick);
  }, [tick]);

  const reset = useCallback(() => {
    target.current = { x: 0, y: 0 };
    glareTarget.current = { ...glareTarget.current, opacity: 0 };
    startLoop();
  }, [startLoop]);

  const handlePointerEnter = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (event.pointerType !== 'mouse' || !canTilt()) return;
      startLoop();
    },
    [canTilt, startLoop]
  );

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (event.pointerType !== 'mouse' || !canTilt()) return;
      const card = cardRef.current;
      if (!card) return;

      const rect = card.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const relativeX = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
      const relativeY = ((event.clientY - rect.top) / rect.height - 0.5) * 2;

      target.current = {
        x: Math.min(Math.max(relativeX, -1), 1),
        y: Math.min(Math.max(relativeY, -1), 1),
      };
      glareTarget.current = {
        x: Math.min(Math.max(((event.clientX - rect.left) / rect.width) * 100, 0), 100),
        y: Math.min(Math.max(((event.clientY - rect.top) / rect.height) * 100, 0), 100),
        opacity: 1,
      };
      startLoop();
    },
    [canTilt, startLoop]
  );

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => {
      if (motion.matches) reset();
    };
    motion.addEventListener?.('change', onChange);
    return () => {
      motion.removeEventListener?.('change', onChange);
      stopLoop();
    };
  }, [reset, stopLoop]);

  return (
    <div className="w-full [perspective:1200px]">
      <div
        ref={cardRef}
        onPointerEnter={handlePointerEnter}
        onPointerMove={handlePointerMove}
        onPointerLeave={reset}
        className={cn(
          'relative transform-gpu rounded-3xl border border-sky-400/30 bg-white/[0.02] p-6 sm:p-10',
          "before:pointer-events-none before:absolute before:-left-16 before:-top-16 before:h-48 before:w-48 before:rounded-full before:bg-sky-500/15 before:blur-2xl before:content-['']",
          className
        )}
        style={{ transformStyle: 'preserve-3d', willChange: 'transform' }}
      >
        {/* Holographic glare that tracks the cursor. */}
        <div
          ref={glareRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-3xl opacity-0"
          style={{
            background:
              'radial-gradient(circle at var(--gx, 50%) var(--gy, 50%), rgba(125, 211, 252, 0.22), transparent 55%), radial-gradient(circle at var(--gx, 50%) var(--gy, 50%), rgba(192, 132, 252, 0.14), transparent 70%)',
          }}
        />

        {/* Thin cyber edge highlight. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-sky-300/50 to-transparent"
        />

        <div className="relative">{children}</div>
      </div>
    </div>
  );
}
