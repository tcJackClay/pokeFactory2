import { useCallback, useLayoutEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { copyUi } from '../data/uiStrings';
import { ProfileCopy, type CopyFeedback } from '../utils/profileCopy';

const clipboard = new ProfileCopy();

export function useProfileCopy() {
  const [feedback, notify] = useState<CopyFeedback>();
  const clear = useCallback((target?: string) => clipboard.clear(notify, target), []);
  useLayoutEffect(() => {
    const hide = () => clear();
    const check = () => { if (document.hidden) hide(); };
    window.addEventListener('pagehide', hide);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.removeEventListener('pagehide', hide);
      document.removeEventListener('visibilitychange', check);
      hide();
    };
  }, [clear]);
  return { feedback, notify, clear };
}

type Target = {
  copy: ReturnType<typeof useProfileCopy>;
  target: string;
  text: string;
};

export function ProfileCopyButton({ copy, target, text, label, className, expiresAt, short }: Target & {
  label: string; className: string; expiresAt?: number; short?: boolean;
}) {
  const state = copy.feedback?.target === target ? copy.feedback.state : undefined;
  const { clear } = copy;
  useLayoutEffect(() => () => clear(target), [clear, target, text, expiresAt]);
  const caption = state === 'copied' ? copyUi.copied : state === 'pending' ? copyUi.pending : label;
  const Icon = state === 'copied' ? Check : Copy;
  return (
    <button type="button" className={className} aria-label={caption}
      aria-busy={state === 'pending'} disabled={state === 'pending' || state === 'busy' || state === 'uncertain' || state === 'expired'}
      onClick={() => clipboard.start(copy.notify, target, text, expiresAt)}>
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span aria-live="polite">{short && caption === label ? copyUi.text : caption}</span>
    </button>
  );
}

export function ProfileCopyNote({ copy, target, text }: Omit<Target, 'text'> & { text?: string }) {
  const state = copy.feedback?.target === target ? copy.feedback.state : undefined;
  if (!state || state === 'copied') return null;
  return (
    <div className="mt-2 space-y-1 text-xs font-bold leading-relaxed text-[var(--wf-ink)]">
      <p role={state === 'pending' ? 'status' : 'alert'}>
        {state === 'pending' ? copyUi.waiting : copyUi[state]}
      </p>
      {text !== undefined && state !== 'expired' && (
        <textarea readOnly aria-label={copyUi.manualLabel} rows={text.includes('\n') ? 4 : 1}
          className="block w-full select-text rounded-lg border border-[var(--wf-border-card)] bg-[var(--wf-bg-panel)] p-2"
          value={text} onFocus={event => event.currentTarget.select()} />
      )}
    </div>
  );
}
