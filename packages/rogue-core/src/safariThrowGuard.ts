/**
 * Safari throw grading with bounded client trust.
 * The client simulates roaming and judges the throw; the server cannot replay that physics,
 * so it constrains what a client may claim:
 *  - throws closer than SAFARI_MIN_THROW_INTERVAL_MS settle as "nice" (no bonus for rapid-fire requests);
 *  - "great" / "excellent" require a plausible upward swipe summary, otherwise they settle as "nice";
 *  - within the last SAFARI_GRADE_WINDOW throws at most SAFARI_MAX_EXCELLENT_IN_WINDOW may be "excellent";
 *  - a curveball adds ×1.1 only on top of "great" or "excellent".
 * The Master Ball always settles as "excellent" and is exempt from the window cap.
 */

export type SafariThrowGrade = 'miss' | 'nice' | 'great' | 'excellent';

export interface SafariSwipeSummary {
  /** Release speed in px/ms (average of the last ~80ms). */
  speed: number;
  /** Direction in degrees, 90 = straight up the screen. */
  angleDeg: number;
  /** Signed max perpendicular deviation of the stroke from its chord, in px. */
  curvature: number;
  durationMs: number;
}

export interface SafariThrowGuardState {
  lastThrowAt?: number;
  recentGrades: SafariThrowGrade[];
}

export const SAFARI_MIN_THROW_INTERVAL_MS = 700;
export const SAFARI_GRADE_WINDOW = 20;
export const SAFARI_MAX_EXCELLENT_IN_WINDOW = 12;
export const SAFARI_MIN_SWIPE_SPEED = 0.35;
export const SAFARI_CURVE_MIN_DEVIATION = 14;
export const SAFARI_CURVE_MULT = 1.1;

export type SafariThrowResolution = {
  ok: true;
  grade: SafariThrowGrade;
  curveMult: number;
  rapid: boolean;
  state: SafariThrowGuardState;
};

function isNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

export function isPlausibleSwipe(swipe: SafariSwipeSummary | undefined | null): swipe is SafariSwipeSummary {
  if (!swipe) return false;
  const { speed, angleDeg, curvature, durationMs } = swipe;
  if (!isNum(speed) || !isNum(angleDeg) || !isNum(curvature) || !isNum(durationMs)) return false;
  if (speed < SAFARI_MIN_SWIPE_SPEED || speed > 8) return false;
  if (durationMs < 40 || durationMs > 15_000) return false;
  if (angleDeg < 15 || angleDeg > 165) return false;
  return Math.abs(curvature) <= 400;
}

export function resolveSafariThrowGrade(input: {
  claimed: SafariThrowGrade | undefined;
  item: string;
  swipe?: SafariSwipeSummary | null;
  curve?: boolean;
  now: number;
  state: SafariThrowGuardState | undefined;
}): SafariThrowResolution {
  const prev: SafariThrowGuardState = input.state ?? { recentGrades: [] };
  const rapid = isNum(prev.lastThrowAt) && input.now - prev.lastThrowAt < SAFARI_MIN_THROW_INTERVAL_MS;

  const claimed: SafariThrowGrade =
    input.claimed === 'excellent' || input.claimed === 'great' || input.claimed === 'nice' || input.claimed === 'miss'
      ? input.claimed
      : 'nice';

  let grade: SafariThrowGrade;
  let curveMult = 1;
  const isMaster = input.item === 'master';

  if (isMaster) {
    grade = 'excellent';
  } else if (claimed === 'miss') {
    grade = 'miss';
  } else {
    const plausible = isPlausibleSwipe(input.swipe) && !rapid;
    grade = claimed === 'nice' ? 'nice' : plausible ? claimed : 'nice';
    if (grade === 'excellent') {
      const excellentCount = prev.recentGrades.filter((g) => g === 'excellent').length;
      if (excellentCount >= SAFARI_MAX_EXCELLENT_IN_WINDOW) grade = 'great';
    }
    if (
      input.curve &&
      plausible &&
      (grade === 'great' || grade === 'excellent') &&
      Math.abs(input.swipe!.curvature) >= SAFARI_CURVE_MIN_DEVIATION
    ) {
      curveMult = SAFARI_CURVE_MULT;
    }
  }

  const recentGrades = isMaster
    ? prev.recentGrades
    : [...prev.recentGrades, grade].slice(-SAFARI_GRADE_WINDOW);
  return { ok: true, grade, curveMult, rapid, state: { lastThrowAt: input.now, recentGrades } };
}
