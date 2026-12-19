type Rect = { top: number; right: number; bottom: number; left: number };
const LONG_PRESS_MS = 600;
type Press = { timeStamp?: number; pointerId: number; clientX: number; clientY: number; isPrimary: boolean; button: number };

export function overlapsTrigger(origin: Rect, confirm: Rect) {
  return confirm.left < origin.right && confirm.right > origin.left &&
    confirm.top < origin.bottom && confirm.bottom > origin.top;
}

/** A new press must start and end on this confirmation, outside the entire opener. */
export class ReleaseGesture {
  private start?: { id: number; x: number; y: number; time: number };
  private validClick = false;
  private consumed = false;

  constructor(readonly origin: Rect) {}

  cancel() {
    this.start = undefined;
    this.validClick = false;
  }

  down(event: Press, confirm: Rect) {
    this.cancel();
    if (!event.isPrimary || event.button !== 0 || !this.inside(event, confirm)) return;
    this.start = { id: event.pointerId, x: event.clientX, y: event.clientY,
      time: event.timeStamp ?? performance.now() };
  }

  private inside(event: Press, rect: Rect) {
    const { clientX: x, clientY: y } = event;
    return !overlapsTrigger(this.origin, rect) &&
      x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom;
  }

  move(event: Press, confirm: Rect) {
    if (!this.start || this.start.id !== event.pointerId || !this.inside(event, confirm) ||
        Math.hypot(event.clientX - this.start.x, event.clientY - this.start.y) > 12) this.cancel();
  }

  up(event: Press, confirm: Rect) {
    this.move(event, confirm);
    // Some touch engines still dispatch click after a stationary long press
    // with neither pointercancel nor contextmenu. Use the input timestamps.
    const elapsed = this.start ? (event.timeStamp ?? performance.now()) - this.start.time : -1;
    this.validClick = event.isPrimary && event.button === 0 && elapsed >= 0 && elapsed < LONG_PRESS_MS;
    this.start = undefined;
  }

  consume(detail: number, confirm: Rect, fromPointer = false) {
    // Keyboard and accessibility activation do not necessarily dispatch pointer events.
    const allowed = !this.consumed && !this.start && !overlapsTrigger(this.origin, confirm) &&
      ((detail === 0 && !fromPointer) || this.validClick);
    this.cancel();
    if (allowed) this.consumed = true;
    return allowed;
  }
}
