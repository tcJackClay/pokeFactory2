import { useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { profileUi } from '../data/uiStrings';
import { actions } from '../utils/actionClient';
import { isActivation, isSeparate, openResetHistory, resetGesture } from '../utils/profileReset';

export type PrepareReset = (saveIssued: boolean) => { isCurrent: () => boolean; submit: () => void };

type Review = {
  opener: HTMLButtonElement;
  intent: ReturnType<PrepareReset>;
  gesture: ReturnType<typeof resetGesture>;
  navigation: NonNullable<ReturnType<typeof openResetHistory>>;
  saveIssued: boolean;
};

type Props = { prepareReset: PrepareReset; saveIssued?: boolean; className: string };

export function ProfileResetButton({ prepareReset, saveIssued = false, className }: Props) {
  const checking = useSyncExternalStore(actions.subscribe, () => actions.snapshot().state === 'checking');
  const [review, setReview] = useState<Review | null>(null);
  const [warning, setWarning] = useState('');
  const [ready, setReady] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const confirm = useRef<HTMLButtonElement>(null);
  const press = useRef<Parameters<typeof resetGesture>[1]>(undefined);
  const backdrop = useRef<number | null>(null);
  const key = useRef<string | null>(null);
  const pointerInput = useRef(false);
  const id = useId();
  const title = saveIssued ? profileUi.saveNew : profileUi.newProfile;

  function dismiss() {
    key.current = null;
    backdrop.current = null;
    review?.gesture.cancel();
    setReview(null);
  }

  useLayoutEffect(() => {
    if (!review) return;
    const { opener, navigation, intent, gesture } = review;
    const modal = dialog.current;
    const button = confirm.current;
    const validate = () => {
      if (document.hidden || !opener.isConnected || !opener.getClientRects().length ||
          !navigation.current() || !intent.isCurrent()) dismiss();
    };
    const leave = () => {
      navigation.close(false);
      dismiss();
    };
    let last: DOMRect | undefined;
    const measure = () => {
      if (!modal || !button) return;
      const strip = button.parentElement!;
      const separate = () => isSeparate(gesture.origin, opener.getBoundingClientRect(), button.getBoundingClientRect());
      // Prefer a centered panel. If the user opened it from the middle of a
      // scrolled page, anchor the actions at the opposite edge of the viewport.
      modal.style.justifyContent = 'center';
      strip.style.order = '';
      if (!separate()) {
        const above = gesture.origin.top + gesture.origin.bottom > modal.clientHeight;
        modal.style.justifyContent = above ? 'start' : 'end';
        if (above) strip.style.order = '-1';
      }
      if (separate()) {
        const next = button.getBoundingClientRect();
        if (last && (last.x !== next.x || last.y !== next.y || last.width !== next.width || last.height !== next.height)) {
          gesture.cancel();
        }
        last = next;
        setReady(true);
      } else {
        setWarning(profileUi.resetLayout);
        dismiss();
      }
    };

    if (!modal || !button || saveIssued !== review.saveIssued || !intent.isCurrent()) {
      navigation.close();
      dismiss();
      return;
    }
    try {
      modal.showModal();
    } catch {
      navigation.close();
      setWarning(profileUi.resetUnavailable);
      dismiss();
      return;
    }
    cancel.current?.focus({ preventScroll: true });
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(measure);
    observer?.observe(modal);
    observer?.observe(button);
    // Even if layout settles at the same coordinates, require a fresh press.
    const viewportChanged = () => {
      gesture.cancel();
      key.current = null;
      measure();
    };
    const viewport = window.visualViewport;
    const unsubscribe = actions.subscribe(validate);
    window.addEventListener('resize', viewportChanged);
    window.addEventListener('scroll', viewportChanged);
    viewport?.addEventListener('resize', viewportChanged);
    viewport?.addEventListener('scroll', viewportChanged);
    window.addEventListener('popstate', leave);
    window.addEventListener('pagehide', leave);
    window.addEventListener('storage', validate);
    document.addEventListener('visibilitychange', validate);
    return () => {
      observer?.disconnect();
      unsubscribe();
      window.removeEventListener('resize', viewportChanged);
      window.removeEventListener('scroll', viewportChanged);
      viewport?.removeEventListener('resize', viewportChanged);
      viewport?.removeEventListener('scroll', viewportChanged);
      window.removeEventListener('popstate', leave);
      window.removeEventListener('pagehide', leave);
      window.removeEventListener('storage', validate);
      document.removeEventListener('visibilitychange', validate);
      modal.close();
      navigation.close();
      if (!document.hidden && opener.isConnected && !opener.disabled && opener.getClientRects().length) {
        opener.focus({ preventScroll: true });
      }
    };
  }, [review, saveIssued]);

  function accept(detail: number, fromPointer: boolean) {
    const button = confirm.current;
    if (!review || !ready || !button || !dialog.current?.open) return;
    const { opener, intent, navigation, gesture } = review;
    const bounds = button.getBoundingClientRect();
    if (document.hidden || !opener.isConnected || !opener.getClientRects().length ||
        saveIssued !== review.saveIssued || !navigation.current() || !intent.isCurrent() ||
        !isSeparate(gesture.origin, opener.getBoundingClientRect(), bounds)) {
      dismiss();
      return;
    }
    if (!gesture.consume(detail, bounds, fromPointer)) return;
    // The session owns a confirmed write. Popping the temporary review entry
    // or unmounting this page must never cancel it or discard its retry.
    intent.submit();
    dismiss();
  }

  return (
    <>
      <button type="button" className={className} disabled={checking} aria-haspopup="dialog" aria-expanded={!!review}
        onPointerDown={event => {
          press.current = { clientX: event.clientX, clientY: event.clientY,
            rect: event.currentTarget.getBoundingClientRect() };
        }}
        onPointerCancel={() => { press.current = undefined; }}
        onKeyDown={event => {
          press.current = undefined;
          if (isActivation(event.key) && event.repeat) event.preventDefault();
        }}
        onClick={event => {
          if (review || checking || document.hidden) return;
          const opener = event.currentTarget;
          const intent = prepareReset(saveIssued);
          const gesture = resetGesture(opener.getBoundingClientRect(), press.current);
          press.current = undefined;
          if (!intent.isCurrent() || typeof HTMLDialogElement === 'undefined' || !HTMLDialogElement.prototype.showModal) {
            setWarning(profileUi.resetUnavailable);
            return;
          }
          try {
            const navigation = openResetHistory(window.history, window);
            if (!navigation) return;
            pointerInput.current = false;
            setWarning('');
            setReady(false);
            setReview({ opener, gesture, navigation, intent, saveIssued });
          } catch {
            setWarning(profileUi.resetUnavailable);
          }
        }}>
        {title}
      </button>
      {warning && <p role="alert" className="w-full text-sm font-bold text-[#be123c] dark:text-[#fda4af]">{warning}</p>}
      {review && createPortal(
        <dialog ref={dialog} aria-modal="true" aria-labelledby={id} aria-describedby={id + '-hint'}
          className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none flex-col items-center overflow-hidden border-0 bg-transparent px-3 pt-[max(12px,env(safe-area-inset-top))] pb-[max(12px,env(safe-area-inset-bottom))] text-[var(--wf-ink)] backdrop:bg-slate-950/60 open:flex"
          onCancel={event => { event.preventDefault(); dismiss(); }}
          onClose={dismiss}
          onKeyDown={event => {
            event.stopPropagation();
            review.gesture.cancel();
            pointerInput.current = false;
            key.current = null;
            if (event.key === 'Escape') {
              event.preventDefault();
              dismiss();
            } else if (event.key === 'Tab') {
              event.preventDefault();
              if (event.target === cancel.current && ready) confirm.current?.focus();
              else cancel.current?.focus();
            } else if (isActivation(event.key) && (event.target === confirm.current || event.repeat)) {
              event.preventDefault();
              if (!event.repeat) key.current = event.key;
            }
          }}
          onKeyUp={event => {
            event.stopPropagation();
            const started = key.current;
            key.current = null;
            if (event.target === confirm.current && isActivation(event.key)) {
              event.preventDefault();
              if (started === event.key && !event.repeat) accept(0, false);
            }
          }}
          onBlurCapture={() => { key.current = null; }}
          onPointerDownCapture={event => {
            key.current = null;
            pointerInput.current = true;
            review.gesture.cancel();
            backdrop.current = event.target === dialog.current && event.isPrimary && event.button === 0
              ? event.pointerId : null;
          }}
          onPointerUp={event => {
            if (event.target !== dialog.current || event.pointerId !== backdrop.current) backdrop.current = null;
          }}
          onPointerCancel={event => { event.stopPropagation(); review.gesture.cancel(); backdrop.current = null; }}
          onContextMenuCapture={() => { review.gesture.cancel(); backdrop.current = null; }}
          onClick={event => {
            event.stopPropagation();
            if (event.target === dialog.current && backdrop.current !== null) dismiss();
          }}>
          <div className="wf-panel flex max-h-full w-full max-w-[400px] flex-col gap-4 p-4">
            <div className="min-h-0 space-y-2 overflow-y-auto overscroll-contain"
              onScroll={() => review.gesture.cancel()}>
              <h2 id={id} className="text-lg font-black">{title}</h2>
              <p id={id + '-hint'} className="text-sm font-bold leading-relaxed">
                {saveIssued ? profileUi.saveHint : profileUi.confirmHint}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-3">
              <button type="button" ref={cancel}
                className="wf-btn wf-btn-slate min-h-11 min-w-16 flex-1 px-2 text-sm" onClick={dismiss}>
                {profileUi.cancel}
              </button>
              <button type="button" ref={confirm} disabled={!ready}
                className="wf-btn wf-btn-danger min-h-11 flex-auto px-3 text-sm"
                onPointerDown={event => review.gesture.down(event, event.currentTarget.getBoundingClientRect())}
                onPointerMove={event => review.gesture.move(event, event.currentTarget.getBoundingClientRect())}
                onPointerUp={event => review.gesture.up(event, event.currentTarget.getBoundingClientRect())}
                onPointerLeave={event => {
                  // A touch can leave implicitly between a valid pointerup and click.
                  if (event.buttons !== 0) review.gesture.cancel();
                }}
                onClick={event => {
                  event.stopPropagation();
                  // Some compatibility clicks have no pointerType or click count.
                  const pointer = pointerInput.current || ('pointerType' in event.nativeEvent && !!event.nativeEvent.pointerType);
                  pointerInput.current = false;
                  accept(event.detail, pointer);
                }}>
                {saveIssued ? profileUi.confirmSave : profileUi.confirmNew}
              </button>
            </div>
          </div>
        </dialog>, document.body,
      )}
    </>
  );
}
