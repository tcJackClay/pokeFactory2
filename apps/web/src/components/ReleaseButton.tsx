import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { actions } from '../utils/actionClient';
import { overlapsTrigger, ReleaseGesture } from '../utils/releaseGesture';

type Review = {
  opener: HTMLButtonElement;
  gesture: ReleaseGesture;
  originSnapshot: string;
  isCurrent: () => boolean;
};

type Props = {
  children: ReactNode;
  className: string;
  label?: string;
  disabled?: boolean;
  title: string;
  count: number;
  consequence: string;
  snapshot: unknown;
  preview: () => ReactNode;
  onConfirm: () => Promise<void>;
};

export function ReleaseButton({
  children, className, label, disabled, title, count, consequence, snapshot, preview, onConfirm,
}: Props) {
  const [review, setReview] = useState<Review | null>(null);
  const [ready, setReady] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const confirm = useRef<HTMLButtonElement>(null);
  const backdropPress = useRef<number | null>(null);
  const id = useId();
  const dismiss = () => setReview(null);
  const available = !!review && !disabled && count > 0 &&
    review.originSnapshot === JSON.stringify(snapshot) && review.isCurrent();

  useLayoutEffect(() => {
    if (!review) return;
    if (!available || !dialog.current?.showModal) {
      dismiss();
      return;
    }
    const modal = dialog.current;
    const opener = review.opener;
    const fallback = opener.closest('[role="dialog"],main') ?? opener.parentElement;
    const validate = () => {
      if (!review.isCurrent() || document.hidden || !opener.isConnected || !opener.getClientRects().length) dismiss();
    };
    const measure = () => {
      const button = confirm.current;
      review.gesture.cancel();
      if (!button) return;
      // Keep the action strip away from the original target, including its corners.
      const overlap = () => overlapsTrigger(review.gesture.origin, button.getBoundingClientRect());
      const strip = button.parentElement!;
      strip.style.order = '';
      if (overlap()) strip.style.order = '-1';
      setReady(!overlap());
    };
    modal.showModal();
    cancel.current?.focus({ preventScroll: true });
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(measure);
    observer?.observe(modal);
    observer?.observe(confirm.current!);
    const unsubscribe = actions.subscribe(validate);
    document.addEventListener('visibilitychange', validate);
    window.addEventListener('pagehide', dismiss);
    window.addEventListener('popstate', dismiss);
    window.addEventListener('resize', measure);
    return () => {
      unsubscribe();
      observer?.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('pagehide', dismiss);
      window.removeEventListener('popstate', dismiss);
      document.removeEventListener('visibilitychange', validate);
      modal.close();
      if (!document.hidden && opener.isConnected && !opener.disabled) opener.focus({ preventScroll: true });
      else requestAnimationFrame(() => {
        if (!document.hidden && document.activeElement === document.body) {
          fallback?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true });
        }
      });
    };
  }, [review, available]);

  return (
    <>
      <button
        type="button" className={className} disabled={disabled || count < 1}
        aria-label={label} aria-haspopup="dialog" aria-expanded={!!review}
        onKeyDown={event => {
          if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
        }}
        onClick={event => {
          const isCurrent = actions.reviewGuard();
          if (review || !isCurrent()) return;
          const opener = event.currentTarget;
          setReady(false);
          setReview({ opener, gesture: new ReleaseGesture(opener.getBoundingClientRect()),
            originSnapshot: JSON.stringify(snapshot), isCurrent });
        }}
      >{children}</button>
      {review && available && createPortal(
        <dialog
          ref={dialog} aria-labelledby={id} aria-describedby={id + '-warning'} aria-modal="true"
          className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-hidden border-0 bg-transparent p-0 text-[var(--wf-ink)] backdrop:bg-slate-950/60"
          onCancel={event => { event.preventDefault(); event.stopPropagation(); dismiss(); }}
          onClick={event => event.stopPropagation()}
          onPointerDownCapture={event => {
            review.gesture.cancel();
            backdropPress.current = null;
            if (event.isPrimary && event.button === 0 && event.target === dialog.current?.firstElementChild) {
              backdropPress.current = event.pointerId;
            }
          }}
          onPointerCancel={() => { review.gesture.cancel(); backdropPress.current = null; }}
          onContextMenuCapture={() => { review.gesture.cancel(); backdropPress.current = null; }}
          onKeyDown={event => {
            event.stopPropagation();
            if (event.key === 'Escape') {
              event.preventDefault();
              dismiss();
            } else if (event.repeat && (event.key === 'Enter' || event.key === ' ')) {
              event.preventDefault();
            } else if (event.key === 'Tab') {
              const nodes = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
                'button:not(:disabled), summary, [tabindex="0"]',
              )).filter(el => el.getClientRects().length);
              const first = nodes[0], last = nodes[nodes.length - 1];
              if (document.activeElement === (event.shiftKey ? first : last)) {
                event.preventDefault();
                (event.shiftKey ? last : first)?.focus();
              }
            }
          }}
        >
          <div
            className="flex h-full flex-col items-center justify-center px-3 pt-[max(12px,env(safe-area-inset-top))] pb-[max(12px,env(safe-area-inset-bottom))]"
            onPointerUp={event => {
              if (event.target !== event.currentTarget || event.pointerId !== backdropPress.current) {
                backdropPress.current = null;
              }
            }}
            onClick={event => {
              if (event.target === event.currentTarget && backdropPress.current !== null) dismiss();
            }}
          >
            <div className="wf-panel flex max-h-full w-full max-w-[430px] flex-col gap-3 overflow-hidden p-3 text-sm">
              <div className="min-h-0 space-y-3 overflow-y-auto overscroll-contain px-0.5"
                role="region" aria-label="放生名单和后果" tabIndex={0}
                onScroll={() => review.gesture.cancel()}>
                <div className="space-y-1">
                  <h2 className="text-base font-black" id={id}>{title}</h2>
                  <p id={id + '-warning'} className="font-bold leading-relaxed">{consequence}</p>
                </div>
                {preview()}
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <button ref={cancel} type="button" className="wf-btn wf-btn-slate min-h-11 min-w-16 flex-1 text-sm"
                  onClick={dismiss}>取消</button>
                <button ref={confirm} type="button" disabled={!ready}
                  className="wf-btn wf-btn-danger min-h-11 flex-auto px-3 text-sm"
                  onPointerDown={e => review.gesture.down(e, e.currentTarget.getBoundingClientRect())}
                  onPointerMove={e => review.gesture.move(e, e.currentTarget.getBoundingClientRect())}
                  onPointerUp={e => review.gesture.up(e, e.currentTarget.getBoundingClientRect())}
                  onClick={event => {
                    event.stopPropagation();
                    const pointer = 'pointerType' in event.nativeEvent && !!event.nativeEvent.pointerType;
                    if (!ready || !review.gesture.consume(event.detail, event.currentTarget.getBoundingClientRect(), pointer)) return;
                    dismiss();
                    if (review.isCurrent() && !document.hidden && review.originSnapshot === JSON.stringify(snapshot)) {
                      void onConfirm();
                    }
                  }}
                >确认放生 {count} 只</button>
              </div>
            </div>
          </div>
        </dialog>, document.body,
      )}
    </>
  );
}
