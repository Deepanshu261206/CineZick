import { useEffect, useRef } from 'react';

interface AdSlotProps {
  src: string;
  id: string;
  zone?: string;
  cfasync?: boolean;
}

type AdScriptElement = HTMLScriptElement & {
  settings?: Record<string, unknown>;
};

export function AdSlot({ src, id, zone, cfasync }: AdSlotProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    if (document.querySelector(`script[data-ad-slot="${id}"]`)) return;

    const script = document.createElement('script') as AdScriptElement;
    script.dataset.adSlot = id;
    if (zone) {
      script.dataset.zone = zone;
    } else {
      script.settings = {};
    }
    if (cfasync !== undefined) {
      script.dataset.cfasync = String(cfasync);
    }
    script.src = src;
    script.async = true;
    script.referrerPolicy = 'no-referrer-when-downgrade';
    container.appendChild(script);
  }, [src, id, zone, cfasync]);

  return (
    <div
      ref={containerRef}
      data-ad-container={id}
      className="flex w-full max-w-full flex-col items-center justify-center"
    />
  );
}
