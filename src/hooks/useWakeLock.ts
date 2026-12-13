import { useEffect, useRef, useState } from 'react';

export type WakeLockStatus = 'unsupported' | 'idle' | 'active' | 'error';

export function useWakeLock(enabled = true): WakeLockStatus {
  const [status, setStatus] = useState<WakeLockStatus>(() =>
    typeof navigator !== 'undefined' && 'wakeLock' in navigator
      ? 'idle'
      : 'unsupported',
  );
  const sentinelRef = useRef<WakeLockSentinel | null>(null);
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) {
      setStatus('unsupported');
      return;
    }

    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const release = () => {
      const sentinel = sentinelRef.current;
      sentinelRef.current = null;
      if (sentinel && !sentinel.released) {
        void sentinel.release().catch(() => {});
      }
    };

    const acquire = async () => {
      if (cancelled || !enabledRef.current) return;
      if (document.visibilityState !== 'visible') return;
      if (sentinelRef.current) return;

      try {
        const sentinel = await navigator.wakeLock.request('screen');
        if (cancelled || !enabledRef.current) {
          void sentinel.release().catch(() => {});
          return;
        }
        sentinelRef.current = sentinel;
        setStatus('active');
        sentinel.addEventListener('release', () => {
          if (sentinelRef.current === sentinel) {
            sentinelRef.current = null;
          }
          if (cancelled || !enabledRef.current) return;
          setStatus('idle');
          if (document.visibilityState === 'visible' && retryTimer === null) {
            retryTimer = setTimeout(() => {
              retryTimer = null;
              void acquire();
            }, 300);
          }
        });
      } catch {
        if (!cancelled) setStatus('error');
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void acquire();
      } else {
        release();
        if (!cancelled) setStatus('idle');
      }
    };

    void acquire();
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      if (retryTimer !== null) {
        clearTimeout(retryTimer);
        retryTimer = null;
      }
      document.removeEventListener('visibilitychange', handleVisibility);
      release();
    };
  }, [enabled]);

  return status;
}
