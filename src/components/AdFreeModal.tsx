import { Eye, EyeOff, ShieldCheck, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import type { AdFreeState } from '../hooks/useAdFree';

interface AdFreeModalProps {
  isOpen: boolean;
  adFreeState: AdFreeState;
  configured: boolean;
  onClose: () => void;
  onUnlock: (code: string) => Promise<{ ok: boolean; error?: string }>;
  onDisable: () => Promise<{ ok: boolean; error?: string }>;
}

export function AdFreeModal({
  isOpen,
  adFreeState,
  configured,
  onClose,
  onUnlock,
  onDisable,
}: AdFreeModalProps) {
  const [code, setCode] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setCode('');
    setShowCode(false);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 60);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.clearTimeout(focusTimer);
    };
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') {
    return null;
  }

  const isActive = adFreeState === 'ad-free';

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    const trimmed = code.trim();
    if (!trimmed) {
      setErrorMsg('Please enter your access code.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    const result = await onUnlock(trimmed);
    setSubmitting(false);

    if (!result.ok) {
      setErrorMsg(result.error || 'Invalid code. Please try again.');
      return;
    }

    setSuccessMsg('Ad-free mode unlocked! Reloading without ads…');
    // Reload so any previously executed ad scripts on this page are completely cleared
    window.setTimeout(() => {
      window.location.reload();
    }, 550);
  };

  const handleDisable = async () => {
    if (submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    const result = await onDisable();
    setSubmitting(false);

    if (!result.ok) {
      setErrorMsg(result.error || 'Unable to turn ads back on right now.');
      return;
    }

    setSuccessMsg('Standard ads re-enabled. Reloading…');
    window.setTimeout(() => {
      window.location.reload();
    }, 450);
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ad-free-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div
        aria-hidden="true"
        onClick={onClose}
        className="absolute inset-0 bg-black/70 backdrop-blur-sm animate-backdrop-in"
      />

      <div className="relative z-10 w-full max-w-md overflow-hidden rounded-3xl border border-white/[0.12] bg-[#151722]/95 p-6 shadow-2xl shadow-black/60 backdrop-blur-xl sm:p-7 animate-modal-in">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close ad-free access modal"
          className="absolute top-4 right-4 flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.10] bg-white/[0.04] text-[#989DB0] transition-colors hover:border-white/[0.2] hover:bg-white/[0.1] hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        {isActive ? (
          <div className="flex flex-col items-center text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-400/35 bg-emerald-500/15 text-emerald-300">
              <ShieldCheck className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2
              id="ad-free-modal-title"
              className="mt-4 font-[family-name:var(--font-display)] text-xl font-bold text-white"
            >
              Ad-Free Mode Active
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#989DB0]">
              All CineZick site ads are completely turned off and stay saved on this device even after closing the app. External player ads controlled by the video host may still appear inside the player.
            </p>

            <div className="mt-5 flex w-full items-center justify-between gap-4 rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-left">
              <div>
                <p className="text-sm font-semibold text-white">Ad-Free Mode</p>
                <p className="text-xs text-emerald-300/90">Switch off anytime (code needed to turn back on)</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={true}
                aria-label="Turn off ad-free mode"
                disabled={submitting}
                onClick={handleDisable}
                className="relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border border-emerald-300/40 bg-emerald-500 p-0.5 transition-colors cursor-pointer disabled:opacity-60"
              >
                <span
                  aria-hidden="true"
                  className="block h-5 w-5 translate-x-5 rounded-full bg-white shadow-sm transition-transform"
                />
              </button>
            </div>

            {errorMsg && (
              <p className="mt-4 w-full rounded-2xl border border-red-400/30 bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-red-200">
                {errorMsg}
              </p>
            )}
            {successMsg && (
              <p className="mt-4 w-full rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-emerald-200">
                {successMsg}
              </p>
            )}

            <button
              type="button"
              onClick={onClose}
              className="mt-6 inline-flex h-11 w-full items-center justify-center rounded-full bg-[#647CFF] px-5 text-sm font-semibold text-white transition-all hover:bg-[#7A8FFF] active:scale-[0.98] cursor-pointer"
            >
              Done
            </button>
          </div>
        ) : (
          <div>
            <div className="flex items-center gap-3 pr-8">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#647CFF]/40 bg-[#647CFF]/15 text-[#9BA8FF]">
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2
                  id="ad-free-modal-title"
                  className="font-[family-name:var(--font-display)] text-xl font-bold text-white"
                >
                  Ad-Free Access
                </h2>
              </div>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-[#B2B7CA]">
              Enter your private code to completely turn off CineZick ads on this device.
            </p>

            {!configured && (
              <p className="mt-4 rounded-2xl border border-amber-400/30 bg-amber-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-amber-200">
                No access code has been set up yet. The site owner can add one under Settings &rarr; Secrets as <span className="font-semibold text-white">AD_FREE_CODE</span>.
              </p>
            )}

            <form onSubmit={handleSubmit} autoComplete="off" className="mt-5 space-y-4">
              <div>
                <label htmlFor="ad-free-code-input" className="sr-only">
                  Access code
                </label>
                <div className="relative">
                  <input
                    ref={inputRef}
                    id="ad-free-code-input"
                    name="cinezick-access-code"
                    type="text"
                    inputMode="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="Enter access code"
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    data-lpignore="true"
                    data-1p-ignore="true"
                    data-bwignore="true"
                    data-form-type="other"
                    maxLength={64}
                    disabled={submitting || !configured}
                    className={`h-12 w-full rounded-2xl border border-white/[0.12] bg-[#0F1118] pr-11 pl-4 text-sm text-white placeholder-[#6E7387] transition-colors focus:border-[#647CFF] focus:outline-none disabled:opacity-50 ${
                      showCode ? '' : '[-webkit-text-security:disc]'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowCode((prev) => !prev)}
                    aria-label={showCode ? 'Hide code' : 'Show code'}
                    className="absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-[#8B91A6] transition-colors hover:bg-white/[0.06] hover:text-white cursor-pointer"
                  >
                    {showCode ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {errorMsg && (
                <p
                  role="alert"
                  className="rounded-2xl border border-red-400/30 bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-red-200"
                >
                  {errorMsg}
                </p>
              )}

              {successMsg && (
                <p
                  role="status"
                  className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-emerald-200"
                >
                  {successMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting || !configured}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#647CFF] px-6 text-sm font-semibold text-white transition-all hover:bg-[#7A8FFF] hover:shadow-[0_10px_28px_-10px_rgba(100,124,255,0.65)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>{submitting ? 'Checking code…' : 'Unlock Ad-Free'}</span>
              </button>
            </form>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
