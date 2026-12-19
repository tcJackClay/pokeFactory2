export type CopyState = 'pending' | 'copied' | 'failed' | 'busy' | 'uncertain' | 'manual' | 'expired';
export type CopyFeedback = { target: string; state: CopyState };
type Notify = (feedback: CopyFeedback | undefined) => void;
type Clock = {
  now(): number;
  after(ms: number, callback: () => void): number;
  cancel(handle: number): void;
};

const browserClock: Clock = {
  now: () => Date.now(),
  after: (ms, callback) => window.setTimeout(callback, ms),
  cancel: handle => window.clearTimeout(handle),
};

const SUCCESS_MS = 1800;
const SLOW_NOTICE_MS = 12_000;

export function remainingSeconds(expiresAt: number, now: number) {
  if (!Number.isFinite(expiresAt)) return 0;
  return Math.max(0, Math.ceil((expiresAt - now) / 1000));
}

// Serialize writes within this document. An abandoned write can still finish
// in the browser, so another click offers manual selection instead of queuing
// text. Keep neither the text nor the browser error in the feedback state.
export class ProfileCopy {
  private visible?: { target: string; notify: Notify; expiresAt?: number; timer?: number; state?: CopyState };
  private writing?: symbol;

  constructor(
    private readonly write: (text: string) => Promise<void> = text => navigator.clipboard.writeText(text),
    private readonly clock: Clock = browserClock,
  ) {}

  clear(notify?: Notify, target?: string) {
    const item = this.visible;
    if (!item || (notify && notify !== item.notify) || (target && target !== item.target)) return;
    if (item.timer !== undefined) this.clock.cancel(item.timer);
    this.visible = undefined;
    item.notify(undefined);
  }

  start(notify: Notify, target: string, text: string, expiresAt?: number) {
    this.clear();
    const item: NonNullable<ProfileCopy['visible']> = { notify, target, expiresAt };
    this.visible = item;
    const report = (state: CopyState) => {
      if (this.visible !== item) return;
      if (expiresAt !== undefined && !remainingSeconds(expiresAt, this.clock.now())) state = 'expired';
      item.state = state;
      notify({ target, state });
      if (state === 'copied') {
        const ms = expiresAt === undefined ? SUCCESS_MS : Math.min(SUCCESS_MS, expiresAt - this.clock.now());
        item.timer = this.clock.after(ms, () => {
          if (this.visible === item) this.clear();
        });
      }
    };
    if (expiresAt !== undefined && !remainingSeconds(expiresAt, this.clock.now())) return report('expired');
    if (this.writing) return report('busy');
    const ticket = Symbol();
    this.writing = ticket;
    report('pending');
    // A timeout cannot revoke a browser write. Never permit a second write
    // until the first settles, even after a page or code change.
    let slow = false;
    const deadline = this.clock.after(SLOW_NOTICE_MS, () => {
      if (this.writing !== ticket) return;
      slow = true;
      report('uncertain');
    });
    const finish = (result: CopyState) => {
      if (this.writing !== ticket) return;
      this.writing = undefined;
      this.clock.cancel(deadline);
      if (!slow && this.visible === item) return report(result);
      // An old result only makes a fresh, deliberate click possible again.
      const next = this.visible;
      if (next && (next.state === 'busy' || next.state === 'uncertain')) {
        next.state = next.expiresAt !== undefined && !remainingSeconds(next.expiresAt, this.clock.now())
          ? 'expired' : 'manual';
        next.notify({ target: next.target, state: next.state });
      }
    };
    try {
      const result = this.write(text);
      if (!result || typeof result.then !== 'function') return finish('failed');
      result.then(value => finish(value === undefined ? 'copied' : 'failed'), () => finish('failed'));
    } catch {
      finish('failed');
    }
  }
}
