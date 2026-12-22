import { useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { NoticeBar } from './WfUi';
import { withBase } from '../utils/basePath';

const POLL_INTERVAL_MS = 3 * 60 * 1000;
const MIN_CHECK_GAP_MS = 30 * 1000;

interface UpdateBannerProps {
  onOpenChangelog?: () => void;
}

/**
 * Lightweight, non-intrusive production update banner.
 * Polls `/version.json` quietly when visible; never interrupts battles or forces a reload.
 */
export function UpdateBanner({ onOpenChangelog }: UpdateBannerProps = {}) {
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
    <NoticeBar
      tone="info"
      variant="floating"
      icon={<RefreshCw className="h-3.5 w-3.5 shrink-0 text-[color:var(--skin-accent-strong)]" />}
      action={
        <div className="flex items-center gap-1.5">
          {onOpenChangelog && (
            <button
              type="button"
              onClick={onOpenChangelog}
              className="wf-btn wf-btn-slate h-9 !rounded-lg px-2.5 text-[11px]"
            >
              日志
            </button>
          )}
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="wf-btn wf-btn-emerald h-9 !rounded-lg px-2.5 text-[11px]"
          >
            更新
          </button>
        </div>
      }
      onDismiss={() => setDismissed(true)}
    >
      发现新版本
    </NoticeBar>
  );
}
