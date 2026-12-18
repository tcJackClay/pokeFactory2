import { useEffect, useRef, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { withBase } from '../utils/basePath';

const POLL_INTERVAL_MS = 3 * 60 * 1000;
const MIN_CHECK_GAP_MS = 30 * 1000;

/**
 * Lightweight, non-intrusive production update banner.
 * Polls `/version.json` quietly when visible; never interrupts battles or forces a reload.
 */
export function UpdateBanner({ hasActiveToast = false }: { hasActiveToast?: boolean }) {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const lastCheckRef = useRef(0);

  useEffect(() => {
    const currentVersion = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';
    if (!import.meta.env.PROD || currentVersion === 'dev') return;

    let stopped = false;

    const checkVersion = async (force = false) => {
      if (stopped || document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (!force && now - lastCheckRef.current < MIN_CHECK_GAP_MS) return;
      lastCheckRef.current = now;
      try {
        const res = await fetch(`${withBase('/version.json')}?t=${now}`, { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as { version?: string };
        if (!stopped && data.version && data.version !== currentVersion) {
          stopped = true;
          window.clearInterval(intervalId);
          setUpdateAvailable(true);
        }
      } catch {
        // Silently ignore transient network hiccups during server restart
      }
    };

    const initialTimer = window.setTimeout(() => {
      void checkVersion(true);
    }, 15_000);

    const intervalId = window.setInterval(() => {
      void checkVersion(false);
    }, POLL_INTERVAL_MS);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void checkVersion(false);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      stopped = true;
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  if (!updateAvailable || dismissed) return null;

  return (
    <div
      className={`pointer-events-none absolute inset-x-3 z-40 transition-[top] ${
        hasActiveToast ? 'top-20' : 'top-2.5'
      }`}
    >
      <div
        role="status"
        className="wf-panel pointer-events-auto flex items-center justify-between gap-2 !rounded-xl px-3 py-2 shadow-lg"
      >
        <div className="flex min-w-0 items-center gap-1.5 text-xs font-black text-[var(--wf-ink)]">
          <RefreshCw className="h-3.5 w-3.5 shrink-0 text-[#14998c]" />
          <span className="truncate">发现新版本 · 战后可更新</span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="wf-btn wf-btn-emerald h-7 !rounded-lg px-2.5 text-[11px]"
          >
            立即更新
          </button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="稍后提醒"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--wf-ink-muted)] hover:text-[var(--wf-ink)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
