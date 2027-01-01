import { useCallback, useEffect, useRef, useState } from 'react';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener: (type: 'release', listener: () => void) => void;
}

interface NavigatorWithWakeLock {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
}

/**
 * Keeps the screen awake during live workout sessions when supported by the browser.
 * Safely re-acquires the lock when returning from another app or locked screen.
 */
export function useWakeLock(active: boolean) {
  const supported =
    typeof navigator !== 'undefined' &&
    Boolean((navigator as NavigatorWithWakeLock).wakeLock?.request);
  const [enabled, setEnabled] = useState(true);
  const [locked, setLocked] = useState(false);
  const sentinelRef = useRef<WakeLockSentinelLike | null>(null);
  const activeRef = useRef(active);
  activeRef.current = active;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  const releaseLock = useCallback(async () => {
    const s = sentinelRef.current;
    sentinelRef.current = null;
    if (s && !s.released) {
      try {
        await s.release();
      } catch {
        // ignore release error
      }
    }
    setLocked(false);
  }, []);

  const inFlightRef = useRef(false);

  const requestLock = useCallback(async () => {
    if (!supported || !active || !enabled) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    if (inFlightRef.current) return;
    if (sentinelRef.current && !sentinelRef.current.released) return;
    inFlightRef.current = true;
    try {
      const sentinel = await (
        navigator as NavigatorWithWakeLock
      ).wakeLock!.request('screen');
      if (!activeRef.current || !enabledRef.current) {
        await sentinel.release().catch(() => {});
        return;
      }
      if (sentinelRef.current && !sentinelRef.current.released) {
        await sentinelRef.current.release().catch(() => {});
      }
      sentinelRef.current = sentinel;
      setLocked(true);
      sentinel.addEventListener('release', () => {
        if (sentinelRef.current === sentinel) {
          sentinelRef.current = null;
          setLocked(false);
        }
      });
    } catch {
      setLocked(false);
    } finally {
      inFlightRef.current = false;
    }
  }, [supported, active, enabled]);

  useEffect(() => {
    if (!active || !enabled) {
      void releaseLock();
      return;
    }
    void requestLock();

    const onVisibility = () => {
      if (!document.hidden && active && enabled) {
        void requestLock();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      void releaseLock();
    };
  }, [active, enabled, requestLock, releaseLock]);

  const toggle = useCallback(() => {
    setEnabled((prev) => !prev);
  }, []);

  return { supported, enabled, locked, toggle };
}
