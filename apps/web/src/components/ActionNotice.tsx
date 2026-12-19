import { useSyncExternalStore } from 'react';
import { actionUi, progressUi } from '../data/uiStrings';
import { actions } from '../utils/actionClient';
import { baseRequest } from '../utils/basePath';

export function ActionNotice({ probe }: { probe: () => void }) {
  const { state, message } = useSyncExternalStore(actions.subscribe, actions.snapshot);
  if (state === 'idle') return null;
  const review = state === 'review';
  const retry = review || state === 'upgrade' || state === 'offline';
  return (
    <div className={retry || state === 'checking'
      ? 'relative z-[160] mx-2 my-1 shrink-0'
      : 'pointer-events-none absolute inset-x-2 top-[calc(var(--sat)+3.25rem)] z-[160]'}>
      <div className="wf-panel mx-auto flex w-fit max-w-full items-center gap-2 px-3 py-2 text-sm text-[var(--wf-ink)] shadow-lg">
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
