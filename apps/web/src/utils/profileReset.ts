import { overlapsTrigger, ReleaseGesture } from './releaseGesture';

type Rect = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>;
type Press = { clientX: number; clientY: number; rect: Rect };

const GAP = 12;

// A touch target can be corrected by the browser. Retain the raw press as
// well as both button bounds, even when the press animation has moved them.
function resetBounds(opener: Rect, down?: Press) {
  return {
    left: Math.min(opener.left, down?.rect.left ?? Infinity, down?.clientX ?? Infinity) - GAP,
    top: Math.min(opener.top, down?.rect.top ?? Infinity, down?.clientY ?? Infinity) - GAP,
    right: Math.max(opener.right, down?.rect.right ?? -Infinity, down?.clientX ?? -Infinity) + GAP,
    bottom: Math.max(opener.bottom, down?.rect.bottom ?? -Infinity, down?.clientY ?? -Infinity) + GAP,
  };
}

export function resetGesture(opener: Rect, down?: Press) {
  return new ReleaseGesture(resetBounds(opener, down));
}

export function isSeparate(origin: Rect, trigger: Rect, button: Rect) {
  return button.right > button.left && button.bottom > button.top &&
    !overlapsTrigger(origin, button) && !overlapsTrigger(resetBounds(trigger), button);
}

export function isActivation(key: string) {
  return key === 'Enter' || key === ' ';
}

type Progress = { snapshot: () => { state: string }; subscribe: (notify: () => void) => () => void };

export function resetReviews(progress: Progress) {
  let cycle = 0;
  const checking = () => progress.snapshot().state === 'checking';
  return {
    checking,
    // A failed read can start and finish between two renders of the same dialog.
    watch: () => progress.subscribe(() => { if (checking()) cycle++; }),
    prepare(matches: () => boolean, commit: () => void) {
      const opened = cycle;
      let active = !checking() && matches();
      const isCurrent = () => {
        if (active && (opened !== cycle || checking() || !matches())) active = false;
        return active;
      };
      return {
        isCurrent,
        submit() {
          if (!isCurrent()) return;
          active = false;
          commit();
        },
      };
    },
  };
}

type ReviewHistory = Pick<History, 'state' | 'back' | 'pushState'>;
let serial = 0;
const returning = new WeakMap<ReviewHistory, string>();

// A temporary entry keeps Back local to the dialog. Neither the underlying
// entry nor an unrelated state pushed while the dialog is open is rewritten.
export function openResetHistory(history: ReviewHistory, events: EventTarget) {
  const marker = Date.now().toString(36) + '-' + (++serial);
  const owns = (token = marker) => {
    try {
      const state = history.state;
      return state?.rogueProfileReset === token && Object.keys(state).length === 1;
    } catch {
      return false;
    }
  };
  const closing = returning.get(history);
  if (closing && owns(closing)) return null;
  history.pushState({ rogueProfileReset: marker }, '');
  let active = true;
  return {
    current: () => active && owns(),
    close(traverse = true) {
      if (!active) return;
      active = false;
      if (!traverse || !owns()) return;
      // Back is asynchronous. A rapid reopening must not push on top of an
      // entry that is already leaving and then consume the wrong popstate.
      const returned = () => {
        if (returning.get(history) === marker) returning.delete(history);
        events.removeEventListener('popstate', returned);
        events.removeEventListener('pagehide', returned);
      };
      returning.set(history, marker);
      events.addEventListener('popstate', returned);
      events.addEventListener('pagehide', returned);
      try { history.back(); }
      catch { returned(); }
    },
  };
}
