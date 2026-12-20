/** Pure swipe-to-throw geometry for the Safari field (no DOM access, unit-testable). */

export interface SwipeSample {
  x: number;
  y: number;
  t: number;
}

export interface SwipeResult {
  cancelled: boolean;
  /** Release speed (px/ms) averaged over the last ~80ms. */
  speed: number;
  /** 90 = straight up the screen. */
  angleDeg: number;
  /** Signed max perpendicular deviation from the chord (px). Positive bends right. */
  curvature: number;
  durationMs: number;
  curve: boolean;
}

export const SWIPE_MIN_SPEED = 0.35;
export const SWIPE_MIN_DISTANCE = 28;
export const SWIPE_CURVE_MIN_DEVIATION = 14;
const RELEASE_WINDOW_MS = 80;

export function summarizeSwipe(samples: SwipeSample[]): SwipeResult {
  const empty: SwipeResult = { cancelled: true, speed: 0, angleDeg: 0, curvature: 0, durationMs: 0, curve: false };
  if (samples.length < 2) return empty;
  const first = samples[0];
  const last = samples[samples.length - 1];
  const durationMs = Math.max(1, last.t - first.t);

  const windowStart = samples.find((s) => last.t - s.t <= RELEASE_WINDOW_MS) ?? first;
  const relDt = Math.max(1, last.t - windowStart.t);
  const speed = Math.hypot(last.x - windowStart.x, last.y - windowStart.y) / relDt;

  const cx = last.x - first.x;
  const cy = last.y - first.y;
  const chord = Math.hypot(cx, cy);
  const angleDeg = (Math.atan2(-cy, cx) * 180) / Math.PI;

  let curvature = 0;
  if (chord > 0) {
    for (const s of samples) {
      // Signed distance from chord line; screen y grows downward, so flip to get "right = positive" for an upward stroke.
      const d = ((s.x - first.x) * cy - (s.y - first.y) * cx) / chord;
      if (Math.abs(d) > Math.abs(curvature)) curvature = -d;
    }
  }

  const cancelled = chord < SWIPE_MIN_DISTANCE || speed < SWIPE_MIN_SPEED || cy >= 0 || angleDeg < 15 || angleDeg > 165;
  return {
    cancelled,
    speed,
    angleDeg,
    curvature,
    durationMs,
    curve: !cancelled && Math.abs(curvature) >= SWIPE_CURVE_MIN_DEVIATION,
  };
}

/**
 * Projects the landing point (field px) along the stroke direction.
 * Faster swipes travel farther; a curveball drifts sideways toward the bend.
 */
export function projectLanding(
  samples: SwipeSample[],
  result: Pick<SwipeResult, 'speed' | 'curvature' | 'curve'>,
  fieldW: number,
  fieldH: number
): { x: number; y: number } {
  const first = samples[0];
  const last = samples[samples.length - 1];
  const cx = last.x - first.x;
  const cy = last.y - first.y;
  const chord = Math.hypot(cx, cy) || 1;
  const dist = Math.min(fieldH * 0.95, Math.max(60, result.speed * 240));
  let x = first.x + (cx / chord) * dist;
  const y = first.y + (cy / chord) * dist;
  if (result.curve) {
    x += Math.sign(result.curvature) * Math.min(34, Math.abs(result.curvature) * 0.9);
  }
  return {
    x: Math.max(fieldW * 0.02, Math.min(fieldW * 0.98, x)),
    y: Math.max(fieldH * 0.04, Math.min(fieldH * 0.98, y)),
  };
}

/** Swipes must start inside the bottom launch strip (ball tray area). */
export function isInLaunchZone(y: number, fieldH: number): boolean {
  return y >= fieldH * 0.74;
}
