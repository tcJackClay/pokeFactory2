import { createContext, useCallback, useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { RunState } from '@rogue/shared';
import { battleEntryUi as ui } from '../data/uiStrings';
import { allFainted, hasRevive } from '../utils/battleEntry';
import { WfModal } from './WfUi';

type Kind = 'battle' | 'rental' | 'lap' | 'evade';
type Pending = {
  owner: symbol;
  action: () => void;
  kind: Kind;
  consequence: string;
  canRevive: boolean;
  trigger: HTMLElement | null;
};
const EntryContext = createContext<((owner: symbol, entry?: Pending) => void) | null>(null);

/** One prompt above all room layouts. Switching tabs only cancels an unconfirmed action. */
export function BattleEntryProvider({ visible, children }: { visible: boolean; children: ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null);
  const current = useRef<Pending | null>(null);
  const back = useRef<HTMLButtonElement>(null);
  const close = useCallback((confirm = false) => {
    const request = current.current;
    if (!request) return;
    current.current = null;
    setPending(null);
    if (confirm) request.action();
    else request.trigger?.focus({ preventScroll: true });
  }, []);
  const update = useCallback((owner: symbol, entry?: Pending) => {
    if (!entry) {
      if (current.current?.owner === owner) close();
    } else if (!current.current && visible) {
      current.current = entry;
      setPending(entry);
    }
  }, [visible, close]);

  const title = pending?.kind === 'rental' ? ui.rentalTitle : ui.title;
  useLayoutEffect(() => {
    if (!pending) return;
    if (!visible) return close();
    const dialog = back.current?.closest('[role="dialog"]');
    dialog?.setAttribute('aria-label', title);
    back.current?.focus({ preventScroll: true });
    const cancel = () => close();
    const onHidden = () => { if (document.hidden) cancel(); };
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('pagehide', cancel);
    return () => {
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('pagehide', cancel);
    };
  }, [pending, visible, close, title]);

  return (
    <EntryContext.Provider value={update}>
      {children}
      {pending && visible && (
        <div className="fixed inset-0 z-[120]" onKeyDownCapture={event => {
          if (event.key === 'Escape') {
            event.stopPropagation();
            event.preventDefault();
            close();
          } else if (event.key === 'Tab') {
            const buttons = event.currentTarget.querySelectorAll('button');
            const first = buttons[0], last = buttons[buttons.length - 1];
            if (event.shiftKey ? event.target === first : event.target === last) {
              event.preventDefault();
              (event.shiftKey ? last : first).focus();
            }
          }
        }}>
          <WfModal variant="dialog" title={title} onClose={() => close()}>
            <div className="min-h-0 overflow-y-auto text-sm font-bold leading-relaxed">
              {pending.kind === 'evade' ? ui.evade : ui.battle}{pending.consequence}
              {pending.canRevive && <p className="mt-2 text-[var(--wf-ink-muted)]">{ui.revive}</p>}
            </div>
            <div className="mt-3 grid shrink-0 grid-cols-2 gap-2">
              <button type="button" ref={back} onClick={() => close()} className="wf-btn wf-btn-slate h-11">
                {ui.cancel}
              </button>
              <button type="button" onClick={() => close(true)} className="wf-btn wf-btn-danger h-11">
                {pending.kind === 'evade' ? ui.confirmEvade : ui.confirm}
              </button>
            </div>
          </WfModal>
        </div>
      )}
    </EntryContext.Provider>
  );
}

export function useBattleEntry(
  run: RunState | null, scope: string, busy: boolean,
  kind: Exclude<Kind, 'evade'> = 'battle', party = run?.party,
) {
  const update = useContext(EntryContext);
  const owner = useRef(Symbol('battle-entry')).current;
  const needsConfirmation = allFainted(party);
  const roster = needsConfirmation ? JSON.stringify(party?.map(mon => mon.uid)) : '';
  // Drop the closure before the next paint if the checkpoint, target, order, HP or busy state changed.
  useLayoutEffect(() => () => update?.(owner), [update, owner, run, scope, roster, busy, kind]);
  function request(action: () => void, evade = false) {
    if (!run || busy || !party?.length) return;
    if (!needsConfirmation) return action();
    update?.(owner, {
      owner, action, kind: evade ? 'evade' : kind,
      consequence: kind !== 'battle' ? ui[kind]
        : run.activeCharms?.includes('charm_extra_life') ? ui.extraLife : ui.defeat,
      canRevive: kind === 'battle' && hasRevive(run.bag.heals),
      trigger: document.activeElement instanceof HTMLElement ? document.activeElement : null,
    });
  }
  return { request, needsConfirmation };
}
