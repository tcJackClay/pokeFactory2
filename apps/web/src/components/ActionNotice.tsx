import { useSyncExternalStore } from 'react';
import { actionUi, progressUi } from '../data/uiStrings';
import {
  clearLocalStorageSaveError,
  getLocalStorageSaveError,
  subscribeLocalStorageSaveError,
} from '../local/localStoragePersistence';
import { actions } from '../utils/actionClient';
import { baseRequest } from '../utils/basePath';

export function ActionNotice({ probe, onOpenBackup }: { probe: () => void; onOpenBackup?: () => void }) {
  const storageError = useSyncExternalStore(subscribeLocalStorageSaveError, getLocalStorageSaveError);
  const { state, message } = useSyncExternalStore(actions.subscribe, actions.snapshot);

  if (storageError) {
    return (
      <div className="relative z-[160] mx-2 my-1 shrink-0">
        <div
          role="alert"
          aria-live="assertive"
          className="wf-panel mx-auto flex w-full max-w-full flex-wrap items-center gap-2 border-rose-400/70 bg-rose-50/95 px-3 py-2 text-xs font-bold text-rose-900 shadow-lg dark:border-rose-500/60 dark:bg-rose-950/95 dark:text-rose-100"
        >
          <span className="min-w-0 basis-full sm:basis-auto sm:flex-1">{storageError}</span>
          {onOpenBackup && (
            <button
              type="button"
              className="wf-btn wf-btn-danger pointer-events-auto min-h-9 shrink-0 px-2.5 text-xs"
              onClick={onOpenBackup}
            >
              导出备份
            </button>
          )}
          <button
            type="button"
            className="wf-btn wf-btn-slate pointer-events-auto min-h-9 shrink-0 px-2 text-xs"
            onClick={clearLocalStorageSaveError}
          >
            知道了
          </button>
        </div>
      </div>
    );
  }

  if (state === 'idle') return null;
  const review = state === 'review';
  const retry = review || state === 'upgrade' || state === 'offline';
  return (
    <div className={retry || state === 'checking'
      ? 'relative z-[160] mx-2 my-1 shrink-0'
      : 'pointer-events-none absolute inset-x-2 top-[calc(var(--sat)+3.25rem)] z-[160]'}>
      <div className="wf-panel mx-auto flex w-fit max-w-[calc(100vw-1rem)] items-center gap-2 px-3 py-2 text-sm text-[var(--wf-ink)] shadow-lg">
        <div role={retry ? 'alert' : 'status'} aria-live={retry ? 'assertive' : 'polite'}>
          <strong className="block">{message}</strong>
          {review && <p className="text-xs">{actionUi.caution}</p>}
        </div>
        {retry && (
          <button type="button" className="wf-btn wf-btn-cyan pointer-events-auto min-h-11 shrink-0 px-2 text-sm"
            onClick={review ? () => void actions.recover(baseRequest) : probe}>
            {review ? progressUi.reload : state === 'upgrade' ? actionUi.checkVersion : actionUi.retry}
          </button>
        )}
      </div>
    </div>
  );
}
