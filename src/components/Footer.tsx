import { useEffect, useState } from 'react';
import { ShieldCheck, Sparkles } from 'lucide-react';
import type { AdFreeState } from '../hooks/useAdFree';
import { AdSlot } from './AdSlot';
import type { NavDestination } from './Navbar';

interface FooterProps {
  adFreeState: AdFreeState;
  onNavigate: (destination: NavDestination) => void;
  onOpenSearch: () => void;
  onOpenAdFree: () => void;
  onDisableAdFree: () => Promise<{ ok: boolean; error?: string }>;
}

const AD_SCRIPTS = [
  {
    id: 'hilltopads-dzado',
    src: '//burdensome-border.com/bLXnV.sVdAG/lq0fYLWRcy/PetmW9NuTZQUIlQkUP/TacX3FN_TgkZ2EM/DTUvtCN/zqcX1wOnTaYUwZOwQX',
  },
  {
    id: 'hilltopads-tdffr',
    src: '//burdensome-border.com/b/XPVnssd.Gwl/0bYNWbcu/Gebmq9wuVZ_U/lpk/PPTTcF3fNtTXk/2NMlz/chtlNgzpcy1/OHTbYQ0uMdQT',
  },
  {
    id: 'hilltopads-bqw',
    src: '//burdensome-border.com/b/XJV/sxd.GXl/0_YIW/ci/bePm/9zuVZlUQlfkpPFT/ck3DNDjfIVzBM/TNc/tBNoz/ck2kMAjEMcysMdQr',
  },
  {
    id: 'hilltopads-ntztr',
    src: '//burdensome-border.com/bPX.Vfspd/G/lt0QYZW/cq/reNmA9vuZZLUqlDkIP/TZcu3/Ngj/IZznMYDOEstINqzjca2aMmjSMKwSNqQX',
  },
];

const POPUNDER_SCRIPT = {
  id: 'hilltopads-popunder-7787277',
  src: '//rude-movie.com/c/DV9K6.bO2e5BlVSbWbQ/9wN/zic/4ZNLzSIS3/N/y/0J3CN/zwg-3KMmjKgyxL',
};

const MONETAG_SCRIPTS = [
  {
    id: 'monetag-12592260',
    src: 'https://al5sm.com/tag.min.js',
    zone: '12592260',
  },
  {
    id: 'monetag-multitag-328767',
    src: 'https://quge5.com/88/tag.min.js',
    zone: '328767',
    cfasync: false,
  },
  {
    id: 'monetag-vignette-12602350',
    src: 'https://n6wxm.com/vignette.min.js',
    zone: '12602350',
  },
];

export function Footer({
  adFreeState,
  onNavigate,
  onOpenSearch,
  onOpenAdFree,
  onDisableAdFree,
}: FooterProps) {
  const [togglingOff, setTogglingOff] = useState(false);
  const isAdFree = adFreeState === 'ad-free';

  useEffect(() => {
    if (!isAdFree || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker
      .getRegistration()
      .then((reg) => reg?.pushManager?.getSubscription())
      .then((sub) => (sub ? sub.unsubscribe() : undefined))
      .catch(() => {});
  }, [isAdFree]);

  const handleToggleSwitch = async () => {
    if (togglingOff) return;
    if (!isAdFree) {
      // Turning Ad-Free ON always requires entering the access code
      onOpenAdFree();
      return;
    }

    setTogglingOff(true);
    const result = await onDisableAdFree();
    if (result.ok) {
      window.location.reload();
    } else {
      setTogglingOff(false);
      onOpenAdFree();
    }
  };

  return (
    <>
      {adFreeState === 'ads' && (
        <>
          <AdSlot id={POPUNDER_SCRIPT.id} src={POPUNDER_SCRIPT.src} />
          {MONETAG_SCRIPTS.map((ad) => (
            <AdSlot
              key={ad.id}
              id={ad.id}
              src={ad.src}
              zone={ad.zone}
              cfasync={ad.cfasync}
            />
          ))}
          <div className="mx-auto my-5 flex w-full max-w-[1440px] flex-wrap items-center justify-center gap-4 px-5 sm:my-6 sm:px-8 lg:px-12">
            {AD_SCRIPTS.map((ad) => (
              <AdSlot key={ad.id} id={ad.id} src={ad.src} />
            ))}
          </div>
        </>
      )}

      <footer className="border-t border-white/[0.12] bg-[#101116]">
        <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-center gap-3 px-5 py-4 text-center sm:px-8 sm:py-5 lg:px-12">
          <div className="flex flex-col items-center">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="font-[family-name:var(--font-display)] text-lg font-bold tracking-[0.06em] text-[#F2F3F7] cursor-pointer hover:opacity-85 transition-opacity"
            >
              <span>Cine</span>
              <span className="text-[#647CFF]">Zick</span>
            </button>
          </div>

          <nav
            className="flex flex-wrap items-center justify-center gap-5 text-sm text-[#989DB0]"
            aria-label="Footer navigation"
          >
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => onNavigate('movies')}
              className="hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              Movies
            </button>
            <button
              type="button"
              onClick={() => onNavigate('tv')}
              className="hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              TV Shows
            </button>
            <button
              type="button"
              onClick={onOpenSearch}
              className="hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              Search
            </button>
          </nav>

          {/* Larger Ad-Free toggle control with switch: turning ON requires a code, turning OFF is one tap */}
          <div
            className={`inline-flex items-center gap-3.5 rounded-full border px-4 py-2 transition-all duration-200 ${
              isAdFree
                ? 'border-emerald-400/40 bg-emerald-500/12 shadow-[0_6px_24px_-12px_rgba(16,185,129,0.55)]'
                : 'border-white/[0.14] bg-[#171923] hover:border-[#647CFF]/50'
            }`}
          >
            <button
              type="button"
              onClick={onOpenAdFree}
              className="flex items-center gap-3 text-left cursor-pointer focus-visible:outline-none"
            >
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border ${
                  isAdFree
                    ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-300'
                    : 'border-[#647CFF]/35 bg-[#647CFF]/15 text-[#9BA8FF]'
                }`}
              >
                {isAdFree ? (
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                )}
              </span>
              <span className="leading-tight">
                <span className="block text-sm font-semibold text-white whitespace-nowrap sm:text-[15px]">
                  Ad-Free Mode
                </span>
                {(togglingOff || !isAdFree) && (
                  <span className="block text-[11px] text-[#989DB0] whitespace-nowrap sm:text-xs">
                    {togglingOff ? 'Turning ads back on…' : 'Code required to turn on'}
                  </span>
                )}
              </span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={isAdFree}
              aria-label={isAdFree ? 'Turn off ad-free mode' : 'Turn on ad-free mode (requires code)'}
              disabled={togglingOff}
              onClick={() => void handleToggleSwitch()}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border p-0.5 transition-colors duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#647CFF] disabled:opacity-60 ${
                isAdFree
                  ? 'border-emerald-300/40 bg-emerald-500'
                  : 'border-white/[0.16] bg-white/[0.12] hover:bg-white/[0.18]'
              }`}
            >
              <span
                aria-hidden="true"
                className={`block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 ease-out ${
                  isAdFree ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <p className="text-xs text-[#6E7387]">© 2026 CineZick</p>
        </div>
      </footer>
    </>
  );
}
