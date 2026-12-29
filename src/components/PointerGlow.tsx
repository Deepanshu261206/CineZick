import { useEffect, useRef } from 'react';

const GLOW_SIZE_PX = 200;
const HALF_SIZE_PX = GLOW_SIZE_PX / 2;

export function PointerGlow() {
  const orbRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    const orb = orbRef.current;
    if (!orb) return;

    // Start gently visible in the viewport so the glow is always present
    let targetX = window.innerWidth * 0.5;
    let targetY = window.innerHeight * 0.35;
    let currentX = targetX;
    let currentY = targetY;
    let pressed = false;
    let usingTouch = false;
    let rafId: number | null = null;

    const applyVisuals = () => {
      if (!orb) return;
      const scale = pressed ? 1.12 : 1;
      orb.style.transform = `translate3d(${(currentX - HALF_SIZE_PX).toFixed(1)}px, ${(
        currentY - HALF_SIZE_PX
      ).toFixed(1)}px, 0) scale(${scale})`;
      orb.style.opacity = pressed ? '0.32' : '0.22';
    };

    const tick = () => {
      const dx = targetX - currentX;
      const dy = targetY - currentY;
      const ease = usingTouch ? 0.38 : 0.24;
      currentX += dx * ease;
      currentY += dy * ease;
      applyVisuals();

      if (Math.abs(dx) > 0.35 || Math.abs(dy) > 0.35) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        currentX = targetX;
        currentY = targetY;
        applyVisuals();
        rafId = null;
      }
    };

    const scheduleTick = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    applyVisuals();

    const handlePointerMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      usingTouch = false;
      targetX = event.clientX;
      targetY = event.clientY;
      scheduleTick();
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      usingTouch = false;
      targetX = event.clientX;
      targetY = event.clientY;
      pressed = true;
      applyVisuals();
      scheduleTick();
    };

    const handlePointerUp = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      pressed = false;
      applyVisuals();
    };

    // Dedicated touch listeners keep tracking continuously even while the browser scrolls
    // (where browsers fire pointercancel and stop dispatching pointermove).
    const handleTouchStart = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!touch) return;
      usingTouch = true;
      targetX = touch.clientX;
      targetY = touch.clientY;
      pressed = true;
      applyVisuals();
      scheduleTick();
    };

    const handleTouchMove = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!touch) return;
      usingTouch = true;
      targetX = touch.clientX;
      targetY = touch.clientY;
      pressed = true;
      scheduleTick();
    };

    const handleTouchEnd = (event: TouchEvent) => {
      if (event.touches.length === 0) {
        pressed = false;
        applyVisuals();
      }
    };

    const listenerOptions: AddEventListenerOptions = { passive: true, capture: true };

    window.addEventListener('pointermove', handlePointerMove, listenerOptions);
    window.addEventListener('pointerdown', handlePointerDown, listenerOptions);
    window.addEventListener('pointerup', handlePointerUp, listenerOptions);
    window.addEventListener('touchstart', handleTouchStart, listenerOptions);
    window.addEventListener('touchmove', handleTouchMove, listenerOptions);
    window.addEventListener('touchend', handleTouchEnd, listenerOptions);
    window.addEventListener('touchcancel', handleTouchEnd, listenerOptions);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', handlePointerMove, listenerOptions);
      window.removeEventListener('pointerdown', handlePointerDown, listenerOptions);
      window.removeEventListener('pointerup', handlePointerUp, listenerOptions);
      window.removeEventListener('touchstart', handleTouchStart, listenerOptions);
      window.removeEventListener('touchmove', handleTouchMove, listenerOptions);
      window.removeEventListener('touchend', handleTouchEnd, listenerOptions);
      window.removeEventListener('touchcancel', handleTouchEnd, listenerOptions);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[55] overflow-hidden"
      style={{ contain: 'strict' }}
    >
      <div
        ref={orbRef}
        className="h-[200px] w-[200px] rounded-full opacity-[0.22] transition-opacity duration-250 ease-out will-change-transform"
        style={{
          background:
            'radial-gradient(circle, rgba(100, 124, 255, 0.85) 0%, rgba(155, 138, 255, 0.36) 36%, rgba(100, 124, 255, 0.08) 58%, rgba(100, 124, 255, 0) 74%)',
        }}
      />
    </div>
  );
}
