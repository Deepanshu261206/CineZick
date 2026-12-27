import { useEffect, useRef } from 'react';

interface AdSlotProps {
  src: string;
  id: string;
}

type AdScriptElement = HTMLScriptElement & {
  settings?: Record<string, unknown>;
};

export function AdSlot({ src, id }: AdSlotProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    if (container.querySelector(`script[data-ad-slot="${id}"]`)) return;

    const script = document.createElement('script') as AdScriptElement;
    script.dataset.adSlot = id;
    script.settings = {};
    script.src = src;
    script.async = true;
    script.referrerPolicy = 'no-referrer-when-downgrade';
    container.appendChild(script);
  }, [src, id]);

  return (
    <div
      ref={containerRef}
      data-ad-container={id}
      className="flex w-full max-w-full flex-col items-center justify-center"
    />
  );
}
