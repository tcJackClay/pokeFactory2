import { BrowserWorkerDecider } from '@rogue/battle-adapter/battle';

let sharedDecider: BrowserWorkerDecider | null = null;
let warmupScheduled = false;

function ensureSharedDecider(): BrowserWorkerDecider | null {
  if (typeof Worker === 'undefined') return null;
  if (!sharedDecider) {
    sharedDecider = new BrowserWorkerDecider(
      () => new Worker(new URL('../workers/aiWorker.ts', import.meta.url), { type: 'module' }),
      { persistent: true }
    );
  }
  return sharedDecider;
}

/**
 * Returns the persistent singleton AI Web Worker decider, clearing any leftover
 * turn cache from a prior battle while keeping the ~8.7MB @pkmn/sim bundle warm.
 */
export function getSharedAiWorkerDecider(): BrowserWorkerDecider | null {
  const decider = ensureSharedDecider();
  if (!decider) return null;
  decider.resetSession();
  return decider;
}

/**
 * Silently pre-boots and warms the singleton AI Worker during browser idle time
 * while the player is exploring the adventure map, eliminating Turn-1 cold-start timeouts.
 */
export function prewarmAiWorker(): void {
  if (typeof window === 'undefined' || typeof Worker === 'undefined') return;
  if (sharedDecider?.isReady() || warmupScheduled) return;
  warmupScheduled = true;

  const runWarmup = () => {
    const decider = ensureSharedDecider();
    decider?.warmup();
  };

  const w = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
  };
  if (typeof w.requestIdleCallback === 'function') {
    w.requestIdleCallback(runWarmup, { timeout: 2500 });
  } else {
    window.setTimeout(runWarmup, 1200);
  }
}
