import { useState } from 'react';
import { Download, PlusSquare, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'navbar' | 'menu';
  onAction?: () => void;
}

export function PWAInstallButton({ variant = 'navbar', onAction }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleInstallClick = async () => {
    await install();
    onAction?.();
  };

  const buttonClasses =
    variant === 'menu'
      ? 'mt-1 flex h-11 w-full items-center gap-2.5 rounded-2xl border border-[#647CFF]/35 bg-[#647CFF]/15 px-4 text-left text-base font-medium text-white transition-colors hover:bg-[#647CFF]/25 cursor-pointer'
      : 'flex h-9 items-center gap-1.5 rounded-full border border-[#647CFF]/45 bg-[#647CFF]/18 px-3 text-sm font-medium text-[#F5F7FC] transition-all duration-200 hover:border-[#647CFF]/80 hover:bg-[#647CFF]/28 hover:text-white active:scale-[0.96] cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#647CFF]';

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={handleInstallClick}
        aria-label="Install CineZick app"
        className={buttonClasses}
      >
        <Download className="h-4 w-4 text-[#DCE2FF]" aria-hidden="true" />
        <span>{variant === 'menu' ? 'Install CineZick' : 'Install'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          aria-label="Install CineZick on iOS"
          className={buttonClasses}
        >
          <Download className="h-4 w-4 text-[#DCE2FF]" aria-hidden="true" />
          <span>{variant === 'menu' ? 'Install CineZick' : 'Install'}</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            className="pointer-events-auto fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-3xl border border-white/[0.16] bg-[#14161f] p-6 text-[#F2F3F7] shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2
                    id="ios-install-title"
                    className="font-[family-name:var(--font-display)] text-lg font-bold tracking-wide text-white"
                  >
                    Install Cine<span className="text-[#647CFF]">Zick</span>
                  </h2>
                  <p className="mt-1 text-xs text-[#989DB0]">
                    Add to your Home Screen on iPhone or iPad
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close install instructions"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/5 text-[#989DB0] hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <ol className="mt-5 space-y-3 text-sm text-[#DDE1EE]">
                <li className="flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5">
                  <Share className="h-4 w-4 shrink-0 text-[#647CFF]" aria-hidden="true" />
                  <span>
                    Tap the <strong>Share</strong> button in Safari.
                  </span>
                </li>
                <li className="flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5">
                  <PlusSquare className="h-4 w-4 shrink-0 text-[#647CFF]" aria-hidden="true" />
                  <span>
                    Scroll down and tap <strong>Add to Home Screen</strong>.
                  </span>
                </li>
              </ol>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-full bg-[#647CFF] py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
