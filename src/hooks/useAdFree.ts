import { useCallback, useEffect, useState } from 'react';

export type AdFreeState = 'loading' | 'ads' | 'ad-free';

interface StatusResponse {
  configured?: boolean;
  active?: boolean;
}

export function useAdFree() {
  const [state, setState] = useState<AdFreeState>('loading');
  const [configured, setConfigured] = useState<boolean>(true);

  useEffect(() => {
    let cancelled = false;

    fetch('/api/ad-free/status', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
    })
      .then(async (res) => {
        if (!res.ok) throw new Error('status unavailable');
        return (await res.json()) as StatusResponse;
      })
      .then((data) => {
        if (cancelled) return;
        setConfigured(data.configured !== false);
        setState(data.active ? 'ad-free' : 'ads');
      })
      .catch(() => {
        if (cancelled) return;
        // Fail open to standard ad-supported browsing if status check cannot be reached
        setState('ads');
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const unlock = useCallback(async (code: string): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await fetch('/api/ad-free/verify', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'CineZick',
        },
        body: JSON.stringify({ code }),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        active?: boolean;
        configured?: boolean;
        error?: string;
      };

      if (payload.configured === false) {
        setConfigured(false);
      }

      if (!res.ok || !payload.active) {
        return {
          ok: false,
          error: payload.error || 'Unable to verify code right now. Please try again.',
        };
      }

      setState('ad-free');
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error. Please check your connection and try again.' };
    }
  }, []);

  const disable = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await fetch('/api/ad-free/disable', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'X-Requested-With': 'CineZick',
        },
      });
      if (!res.ok) {
        return { ok: false, error: 'Unable to update ad setting right now.' };
      }
      setState('ads');
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error. Please try again.' };
    }
  }, []);

  return { state, configured, unlock, disable };
}
