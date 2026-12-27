import type { SafariShopItemKind, SafariZoneArea } from '@rogue/shared';
import type { SwipeResult } from './safariSwipe';

export type SafariNotice =
  | { kind: 'aim'; area: SafariZoneArea; uid: string; text: string; sling?: { x: number; y: number; swipe: SwipeResult } }
  | { kind: 'message' | 'error' | 'collected' | 'refund'; text: string };

interface FieldState {
  area: SafariZoneArea;
  poolSize: number;
  roaming: ReadonlySet<string>;
  item: SafariShopItemKind;
  notice: SafariNotice | null;
  busy: boolean;
  animating: boolean;
  review: boolean;
}

// The verified save can already be empty while the ball is still shaking.
export function safariFieldView(state: FieldState) {
  const blocked = state.busy || state.animating || state.review;
  const aim = state.notice?.kind === 'aim' ? state.notice : null;
  const invalidAim = !!aim && (
    state.item !== 'master' || aim.area !== state.area || !state.roaming.has(aim.uid)
  );
  const notice = blocked || invalidAim ? null : state.notice;
  return {
    blocked,
    invalidAim,
    notice,
    aimedUid: notice?.kind === 'aim' ? notice.uid : null,
    showPc: notice?.kind === 'collected',
    emptyAction: blocked || state.roaming.size > 0 ? null : state.poolSize === 0 ? 'adventure' : 'refresh',
  };
}

// A released sling picks an individual. Confirming must never retarget a neighbour.
export function masterBallDecision(
  uid: string, aimedUid: string | null, swiped: boolean, confirmingUid?: string,
) {
  if (confirmingUid !== undefined) {
    return swiped && confirmingUid === uid && aimedUid === uid ? 'throw' : 'stale';
  }
  return !swiped && aimedUid === uid ? 'throw' : 'aim';
}

// Keep the actual feedback chip within the field, independently of the
// landing point, ball scale and bounce. Leave room for the area tag above
// and the capture sparkles below.
export function safariRatingPosition(
  width: number, height: number, chipWidth: number, chipHeight: number, xPct: number, yPct: number,
) {
  const inset = 8;
  const centerX = width * xPct / 100;
  const centerY = height * yPct / 100;
  const above = centerY - 32 - chipHeight;
  const below = centerY + 48;
  const top = above < 36 && below + chipHeight <= height - inset ? below : above;
  return {
    left: Math.max(inset, Math.min(width - inset - chipWidth, centerX - chipWidth / 2)),
    top: Math.max(inset, Math.min(height - inset - chipHeight, top)),
  };
}

// Local presentation ownership only. The action client owns the write and its receipt.
export class SafariInteraction {
  private id = 0;
  private active = false;
  private pressed: EventTarget | null = null;

  begin() {
    if (this.active) return null;
    this.cancelPress();
    this.active = true;
    return ++this.id;
  }

  owns(id: number) {
    return this.active && id === this.id;
  }

  finish(id: number) {
    if (!this.owns(id)) return false;
    this.active = false;
    return true;
  }

  invalidate() {
    this.active = false;
    this.cancelPress();
  }

  press(target: EventTarget, available: boolean) {
    this.pressed = available && !this.active ? target : null;
  }

  cancelPress() {
    this.pressed = null;
  }

  // A touch can start over the field and end over a newly mounted button.
  // Keyboard and assistive activation have no corresponding pointerdown.
  acceptClick(target: EventTarget, fromPointer: boolean) {
    const accepted = !this.active && (!fromPointer || this.pressed === target);
    this.cancelPress();
    return accepted;
  }
}
