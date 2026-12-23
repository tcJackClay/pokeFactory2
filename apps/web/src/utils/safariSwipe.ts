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

/** Slingshot pullback-to-throw geometry (WYSIWYG preview === exact release landing). */
export const SLINGSHOT_MIN_PULL = 18;
export const SLINGSHOT_CURVE_MIN_DEVIATION = 20;
export const SLINGSHOT_ANCHOR_X_RATIO = 0.5;
export const SLINGSHOT_ANCHOR_Y_RATIO = 0.88;

export interface SlingshotState {
  active: boolean;
  cancelled: boolean;
  anchorX: number;
  anchorY: number;
  pouchX: number;
  pouchY: number;
  landX: number;
  landY: number;
  controlX: number;
  controlY: number;
  power: number;
  curve: boolean;
  curvature: number;
  swipe: SwipeResult;
}

/**
 * Evaluates a slingshot pullback gesture from pointerdown (`samples[0]`) to current/release (`samples[last]`).
 * Pulling downward/sideways stretches the elastic pouch and projects a 100% deterministic parabolic landing point.
 * Drawing an arched pullback (perpendicular deviation >= SLINGSHOT_CURVE_MIN_DEVIATION) charges a curveball.
 */
export function evaluateSlingshot(
  samples: SwipeSample[],
  fieldW: number,
  fieldH: number
): SlingshotState {
  const anchorX = fieldW * SLINGSHOT_ANCHOR_X_RATIO;
  const anchorY = fieldH * SLINGSHOT_ANCHOR_Y_RATIO;
  const emptySwipe: SwipeResult = {
    cancelled: true,
    speed: 0,
    angleDeg: 0,
    curvature: 0,
    durationMs: 0,
    curve: false,
  };
  if (samples.length < 2 || fieldW <= 0 || fieldH <= 0) {
    return {
      active: false,
      cancelled: true,
      anchorX,
      anchorY,
      pouchX: anchorX,
      pouchY: anchorY,
      landX: anchorX,
      landY: anchorY,
      controlX: anchorX,
      controlY: anchorY,
      power: 0,
      curve: false,
      curvature: 0,
      swipe: emptySwipe,
    };
  }

  const first = samples[0];
  const last = samples[samples.length - 1];
  const rawDurationMs = Math.max(60, Math.round(last.t - first.t));
  const pullX = last.x - first.x;
  const pullY = last.y - first.y;
  const pullDist = Math.hypot(pullX, pullY);

  // Opposite of pullback vector is the upward firing direction
  const aimX = -pullX;
  const aimY = -pullY;
  const angleDeg = (Math.atan2(-aimY, aimX) * 180) / Math.PI;

  const cancelled =
    pullDist < SLINGSHOT_MIN_PULL ||
    aimY >= -10 ||
    angleDeg < 15 ||
    angleDeg > 165;

  // Detect deliberate curved pullback / lateral whip relative to pullback chord
  let maxDev = 0;
  if (pullDist > 0) {
    for (const s of samples) {
      // Signed perpendicular distance from chord first -> last
      const d = ((s.x - first.x) * pullY - (s.y - first.y) * pullX) / pullDist;
      if (Math.abs(d) > Math.abs(maxDev)) maxDev = d;
    }
  }
  const clampedCurvature = Math.max(-120, Math.min(120, maxDev));
  const curve = !cancelled && Math.abs(clampedCurvature) >= SLINGSHOT_CURVE_MIN_DEVIATION;

  const maxPull = Math.max(85, Math.min(135, fieldH * 0.38));
  const power = cancelled
    ? 0
    : Math.max(0, Math.min(1, (pullDist - SLINGSHOT_MIN_PULL) / Math.max(1, maxPull - SLINGSHOT_MIN_PULL)));

  const pouchLen = Math.min(36, pullDist * 0.42);
  const pouchX =
    pullDist > 0
      ? Math.max(20, Math.min(fieldW - 20, anchorX + (pullX / pullDist) * pouchLen))
      : anchorX;
  const pouchY =
    pullDist > 0
      ? Math.max(anchorY - 12, Math.min(fieldH - 12, anchorY + (pullY / pullDist) * pouchLen))
      : anchorY;

  if (cancelled) {
    return {
      active: false,
      cancelled: true,
      anchorX,
      anchorY,
      pouchX,
      pouchY,
      landX: anchorX,
      landY: anchorY,
      controlX: anchorX,
      controlY: anchorY,
      power: 0,
      curve: false,
      curvature: 0,
      swipe: { ...emptySwipe, durationMs: rawDurationMs },
    };
  }

  const minFlight = Math.max(38, fieldH * 0.13);
  const maxFlight = Math.hypot(fieldW * 0.48, fieldH * 0.78);
  const flightDist = minFlight + power * (maxFlight - minFlight);
  const ux = aimX / pullDist;
  const uy = aimY / pullDist;
  const curveDriftX = curve ? Math.sign(clampedCurvature) * Math.min(26, Math.abs(clampedCurvature) * 0.45) : 0;

  const landX = Math.max(fieldW * 0.04, Math.min(fieldW * 0.96, anchorX + ux * flightDist + curveDriftX));
  const landY = Math.max(fieldH * 0.06, Math.min(fieldH * 0.84, anchorY + uy * flightDist));

  const controlX = (anchorX + landX) / 2 + (curve ? Math.sign(clampedCurvature) * 34 : 0);
  const controlY = Math.min(anchorY, landY) - (26 + power * 36);

  const launchSpeed = Number((0.45 + power * 1.95).toFixed(3));
  const swipe: SwipeResult = {
    cancelled: false,
    speed: launchSpeed,
    angleDeg,
    curvature: curve ? clampedCurvature : 0,
    durationMs: Math.min(14_000, rawDurationMs),
    curve,
  };

  return {
    active: true,
    cancelled: false,
    anchorX,
    anchorY,
    pouchX,
    pouchY,
    landX,
    landY,
    controlX,
    controlY,
    power,
    curve,
    curvature: swipe.curvature,
    swipe,
  };
}
