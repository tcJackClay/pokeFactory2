import { useId } from 'react';
import type { BattleGimmickId } from '@rogue/shared';

export type GimmickIconKind = BattleGimmickId | 'healing_flask';

const TERA_TYPE_HEX: Record<string, [string, string]> = {
  Normal: ['#cbd5e1', '#64748b'],
  Fire: ['#fb923c', '#dc2626'],
  Water: ['#38bdf8', '#2563eb'],
  Electric: ['#fde047', '#d97706'],
  Grass: ['#4ade80', '#16a34a'],
  Ice: ['#67e8f9', '#0284c7'],
  Fighting: ['#f87171', '#b91c1c'],
  Poison: ['#c084fc', '#7e22ce'],
  Ground: ['#fcd34d', '#b45309'],
  Flying: ['#93c5fd', '#4f46e5'],
  Psychic: ['#f472b6', '#db2777'],
  Bug: ['#a3e635', '#65a30d'],
  Rock: ['#d6d3d1', '#78716c'],
  Ghost: ['#a78bfa', '#5b21b6'],
  Dragon: ['#818cf8', '#4338ca'],
  Dark: ['#94a3b8', '#334155'],
  Steel: ['#e2e8f0', '#475569'],
  Fairy: ['#f9a8d4', '#ec4899'],
};

/**
 * Official Pokémon FRDA-faithful battle gimmick emblems (vivid official fill + crisp #160b0a contour)
 * for tactile clickable battle buttons & status medallions:
 * - Mega Evolution: Slanted S-curve DNA emblem with rainbow spectrum gradient & 4 dark cutouts
 * - Z-Move: Alola Z-Power broad chevron & 3-tier lightning pedestal with warm gold gradient
 * - Dynamax: Galar X-Star emblem with white core, neon magenta inner rim & 3-bar right leg
 * - Terastallization: Paldea 6-point crystal star with white core, type/emerald rim & dark hex center
 * - Healing Flask: Pure flat restorative vial for Town UI
 */
export function GimmickIcon({
  kind,
  teraType,
  className = 'h-4 w-4',
}: {
  kind: GimmickIconKind;
  teraType?: string;
  className?: string;
}) {
  const uid = useId().replace(/:/g, '');

  if (kind === 'mega') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className={`shrink-0 ${className}`}
      >
        <defs>
          <linearGradient id={`mega-spec-${uid}`} x1="4" y1="3" x2="20" y2="21" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ff8a1f" />
            <stop offset="28%" stopColor="#fde047" />
            <stop offset="52%" stopColor="#4ade80" />
            <stop offset="76%" stopColor="#38bdf8" />
            <stop offset="100%" stopColor="#f472b6" />
          </linearGradient>
        </defs>
        <path
          d="M14.7 2.2C9.5 2.8 4.8 5.9 4.0 9.7C3.4 13.0 5.8 15.6 8.6 17.5C10.0 18.4 10.7 20.1 11.4 21.9C16.0 21.0 19.8 18.2 20.2 14.3C20.6 11.0 17.6 8.8 15.1 7.1C13.9 6.3 13.8 4.4 14.7 2.2Z"
          fill={`url(#mega-spec-${uid})`}
          stroke="#160b0a"
          strokeWidth="2.3"
          strokeLinejoin="round"
        />
        {/* 4 iconic dark cutouts matching official Mega Evolution FRDA emblem */}
        <path d="M12.3 4.8L12.6 7.4L9.2 6.0C10.2 5.4 11.3 5.0 12.3 4.8Z" fill="#160b0a" />
        <path d="M7.0 8.1L16.0 11.8L15.1 13.6L6.1 9.9L7.0 8.1Z" fill="#160b0a" />
        <path d="M6.5 12.2L17.0 16.0L16.0 17.7L6.9 14.1C6.6 13.5 6.5 12.8 6.5 12.2Z" fill="#160b0a" />
        <path d="M11.6 18.3L14.8 19.3C13.9 19.9 13.0 20.3 12.1 20.5L11.6 18.3Z" fill="#160b0a" />
      </svg>
    );
  }

  if (kind === 'zmove') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className={`shrink-0 ${className}`}
      >
        <defs>
          <linearGradient id={`z-gold-${uid}`} x1="4" y1="3" x2="20" y2="21" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="48%" stopColor="#facc15" />
            <stop offset="100%" stopColor="#f59e0b" />
          </linearGradient>
        </defs>
        {/* Top Alola Z-Power Chevron */}
        <path
          d="M12 2.5L21.5 9.2L12 7.1L2.5 9.2L12 2.5Z"
          fill={`url(#z-gold-${uid})`}
          stroke="#160b0a"
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
        {/* 3-Tier Spiky Z-Power Lightning Pedestal */}
        <path
          d="M6.7 10.6H17.3L14.9 13.0L19.4 15.5L15.0 18.0L17.5 21.2H6.5L9.0 18.0L4.6 15.5L9.1 13.0L6.7 10.6Z"
          fill={`url(#z-gold-${uid})`}
          stroke="#160b0a"
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (kind === 'dynamax') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className={`shrink-0 ${className}`}
      >
        {/* Outer bold dark contour wrapping the Galar Dynamax X-Star */}
        <path
          d="M12 2.4L13.7 6.8L21.4 2.8L14.6 10.6L21.8 20.9L14.5 19.0L12 14.3L9.5 19.0L2.2 20.9L9.4 10.6L2.6 2.8L10.3 6.8L12 2.4Z"
          fill="#160b0a"
          stroke="#160b0a"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        {/* Crisp white core with official neon pink-magenta inner trim */}
        <path
          d="M12 3.1L13.5 7.2L20.4 3.6L14.1 10.7L20.7 20.1L14.7 18.5L12 13.4L9.3 18.5L3.3 20.1L9.9 10.7L3.6 3.6L10.5 7.2L12 3.1Z"
          fill="#ffffff"
          stroke="#f43f8e"
          strokeWidth="1.45"
          strokeLinejoin="round"
        />
        {/* Signature Dynamax inner X seam + 3 magenta stripes on lower-right leg */}
        <path
          d="M9.9 10.7L12 13.4L14.1 10.7"
          stroke="#f43f8e"
          strokeWidth="1.35"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M12.6 15.2L15.6 12.6M13.8 17.2L17.4 14.5"
          stroke="#f43f8e"
          strokeWidth="1.45"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (kind === 'healing_flask') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className={`shrink-0 ${className}`}
      >
        <rect x="9.2" y="2.2" width="5.6" height="2.6" rx="1.1" fill="#f59e0b" />
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M9.6 5.6H14.4V8.5L19.0 15.5C20.5 17.8 18.8 21.2 15.8 21.2H8.2C5.2 21.2 3.5 17.8 5.0 15.5L9.6 8.5V5.6ZM11.0 12.2V14.2H9.0V16.2H11.0V18.2H13.0V16.2H15.0V14.2H13.0V12.2H11.0Z"
          fill="#0d9488"
        />
      </svg>
    );
  }

  // Terastallization: Official FRDA 6-Point Crystal Star (dark contour + emerald/type rim + crisp white core + dark vertical hex core)
  const [cLight, cMain] = (teraType && TERA_TYPE_HEX[teraType]) || ['#34d399', '#10b981'];
  const rimColor = teraType ? cMain : cLight;
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {/* Outer dark contour */}
      <path
        d="M12 1.8L14.5 7.9L20.6 7.3L16.2 12L20.6 16.7L14.5 16.1L12 22.2L9.5 16.1L3.4 16.7L7.8 12L3.4 7.3L9.5 7.9L12 1.8Z"
        fill="#160b0a"
        stroke="#160b0a"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      {/* White crystal core with colored inner rim */}
      <path
        d="M12 2.4L14.3 8.1L19.9 7.6L15.8 12L19.9 16.4L14.3 15.9L12 21.6L9.7 15.9L4.1 16.4L8.2 12L4.1 7.6L9.7 8.1L12 2.4Z"
        fill="#ffffff"
        stroke={rimColor}
        strokeWidth="1.55"
        strokeLinejoin="round"
      />
      {/* Vertical hexagonal core with colored rim + dark center */}
      <path
        d="M12 8.2L13.8 9.6V14.4L12 15.8L10.2 14.4V9.6L12 8.2Z"
        fill="#160b0a"
        stroke={rimColor}
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Semantic label + chip styling for the bottom Move Preview Bar.
 * Returns null for neutral 1x effectiveness.
 */
export function getEffectivenessMeta(
  eff?: number
): { label: string; cls: string } | null {
  if (eff === undefined || eff === 1) return null;
  if (eff === 0) {
    return {
      label: '没有效果',
      cls: 'bg-rose-500/15 text-rose-600 dark:text-rose-300',
    };
  }
  if (eff >= 4) {
    return {
      label: '效果极佳',
      cls: 'bg-emerald-500/18 text-emerald-700 dark:text-emerald-300',
    };
  }
  if (eff >= 2) {
    return {
      label: '效果绝佳',
      cls: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300',
    };
  }
  if (eff <= 0.25) {
    return {
      label: '几乎无效',
      cls: 'bg-amber-600/18 text-amber-700 dark:text-amber-300',
    };
  }
  return {
    label: '效果不好',
    cls: 'bg-amber-500/15 text-amber-600 dark:text-amber-300',
  };
}

/**
 * Pokémon Champions 5-Tier Bare Geometric Type Effectiveness Icons (NO numeric 2x/4x, NO outer dark circle box):
 * - 4x+: Filled bright emerald star (效果极佳)
 * - 2x:  Concentric emerald double-ring (效果绝佳)
 * - 1x:  Hidden (null)
 * - 0.5x: Hollow amber downward triangle (效果不好)
 * - 0.25x: Filled deep-amber downward triangle (几乎无效)
 * - 0x:  Crisp rose × cross (没有效果)
 */
export function EffectivenessIcon({
  eff,
  className = 'h-5 w-5',
}: {
  eff?: number;
  className?: string;
}) {
  if (eff === undefined || eff === 1) return null;

  if (eff === 0) {
    return (
      <span
        title="没有效果"
        aria-label="没有效果"
        className={`inline-flex shrink-0 items-center justify-center ${className}`}
      >
        <svg viewBox="0 0 20 20" fill="none" className="h-full w-full">
          <path
            d="M5 5l10 10M15 5L5 15"
            stroke="#f43f5e"
            strokeWidth="2.9"
            strokeLinecap="round"
          />
        </svg>
      </span>
    );
  }

  if (eff >= 4) {
    return (
      <span
        title="效果极佳"
        aria-label="效果极佳"
        className={`inline-flex shrink-0 items-center justify-center ${className}`}
      >
        <svg viewBox="0 0 20 20" fill="none" className="h-full w-full">
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M10 1.4L12.6 6.7L18.4 7.5L14.2 11.6L15.2 17.4L10 14.6L4.8 17.4L5.8 11.6L1.6 7.5L7.4 6.7L10 1.4ZM10 8.1A2 2 0 1 0 10 12.1A2 2 0 1 0 10 8.1Z"
            fill="#10b981"
          />
        </svg>
      </span>
    );
  }

  if (eff >= 2) {
    return (
      <span
        title="效果绝佳"
        aria-label="效果绝佳"
        className={`inline-flex shrink-0 items-center justify-center ${className}`}
      >
        <svg viewBox="0 0 20 20" fill="none" className="h-full w-full">
          <circle cx="10" cy="10" r="7.5" stroke="#10b981" strokeWidth="2.3" />
          <circle cx="10" cy="10" r="3.4" stroke="#10b981" strokeWidth="2.1" />
        </svg>
      </span>
    );
  }

  if (eff <= 0.25) {
    return (
      <span
        title="几乎无效"
        aria-label="几乎无效"
        className={`inline-flex shrink-0 items-center justify-center ${className}`}
      >
        <svg viewBox="0 0 20 20" fill="none" className="h-full w-full">
          <path d="M2.6 4.8H17.4L10 17.2L2.6 4.8Z" fill="#d97706" />
        </svg>
      </span>
    );
  }

  // 0.5x: Hollow downward triangle
  return (
    <span
      title="效果不好"
      aria-label="效果不好"
      className={`inline-flex shrink-0 items-center justify-center ${className}`}
    >
      <svg viewBox="0 0 20 20" fill="none" className="h-full w-full">
        <path
          d="M3.6 5.4h12.8L10 16 3.6 5.4z"
          stroke="#f59e0b"
          strokeWidth="2.3"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

/**
 * Strict pure flat-vector icons for Bottom Battle & Route Action Tabs:
 * - moves: Flat crossed crimson/orange battle blades
 * - bag: Flat warm-amber adventurer's backpack
 * - party: Reuses flat-vector PokeballStatusIcon
 * - run: Flat sky-blue swift wind wing
 */
export function BattleActionIcon({
  kind,
  className = 'h-[18px] w-[18px]',
}: {
  kind: 'moves' | 'bag' | 'party' | 'run';
  className?: string;
}) {
  if (kind === 'moves') {
    return (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
        {/* Back Blade (Top-Right to Bottom-Left) */}
        <path d="M19.8 3.2L20.8 7.2L10.2 17.8L6.2 13.8L16.8 3.2H19.8Z" fill="#f97316" />
        <path d="M4.6 12.6L11.4 19.4L9.8 21L3 14.2L4.6 12.6Z" fill="#f59e0b" />
        <path d="M3.2 20.8L6.8 17.2L8.4 18.8L4.8 22.4L3.2 20.8Z" fill="#d97706" />
        {/* Front Blade (Top-Left to Bottom-Right) */}
        <path d="M4.2 3.2L3.2 7.2L13.8 17.8L17.8 13.8L7.2 3.2H4.2Z" fill="#ef4444" />
        <path d="M19.4 12.6L12.6 19.4L14.2 21L21 14.2L19.4 12.6Z" fill="#fbbf24" />
        <path d="M20.8 20.8L17.2 17.2L15.6 18.8L19.2 22.4L20.8 20.8Z" fill="#b45309" />
      </svg>
    );
  }

  if (kind === 'bag') {
    return (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
        {/* Top Handle */}
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M8.2 6.8V5.4C8.2 3.5 9.9 2.2 12 2.2C14.1 2.2 15.8 3.5 15.8 5.4V6.8H13.6V5.5C13.6 4.7 12.9 4.2 12 4.2C11.1 4.2 10.4 4.7 10.4 5.5V6.8H8.2Z"
          fill="#ea580c"
        />
        {/* Backpack Main Body */}
        <rect x="4" y="6.4" width="16" height="14.6" rx="3.8" fill="#f97316" />
        {/* Top Flap */}
        <path d="M4 10.2C4 8.1 5.7 6.4 7.8 6.4H16.2C18.3 6.4 20 8.1 20 10.2V11.6C20 13.1 18.8 14.2 17.3 14.2H6.7C5.2 14.2 4 13.1 4 11.6V10.2Z" fill="#fb923c" />
        {/* Golden Clasp */}
        <rect x="10" y="11.8" width="4" height="3.8" rx="1.1" fill="#fde047" />
        {/* Lower Pocket Accent */}
        <rect x="7.6" y="17.4" width="8.8" height="1.8" rx="0.9" fill="#fed7aa" />
      </svg>
    );
  }

  if (kind === 'party') {
    return <PokeballStatusIcon alive className={className} />;
  }

  // run: Pure Flat Swift Wing & Wind Bars
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
      <rect x="2.2" y="9.4" width="5.2" height="2" rx="1" fill="#7dd3fc" />
      <rect x="1.8" y="13.2" width="6.2" height="2" rx="1" fill="#38bdf8" />
      <rect x="3.4" y="17" width="4.4" height="2" rx="1" fill="#7dd3fc" />
      <path
        d="M8.4 17.2C10.8 10.4 15.8 6 21.8 4.8C20.9 8.8 19.1 11.4 16.2 13.1C17.8 13 19.2 12.6 20.4 11.9C19.4 15.1 17 17.2 13.4 17.9L15.6 18.6C13.6 20.1 11.1 20.6 8.4 20.1V17.2Z"
        fill="#0ea5e9"
      />
      <path
        d="M11.6 13.8C13.6 11.1 16.1 9.1 19 7.8C17.9 10.2 16.2 11.9 13.6 13.1L11.6 13.8Z"
        fill="#bae6fd"
      />
    </svg>
  );
}

/**
 * Pure flat-vector 12px semantic icons for Weather, Terrain, Trick Room, and Status pills inside Battle HUD.
 * Status silhouettes stay 100% unified with BareStatusIcon and inherit pill text color via `currentColor`.
 */
export function WeatherStatusIcon({
  kind,
  className = 'h-3 w-3',
}: {
  kind: string;
  className?: string;
}) {
  const k = kind.toLowerCase();

  // Status (unified silhouettes with BareStatusIcon, inheriting pill contrast via currentColor)
  if (k === 'brn') {
    return (
      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
        <path
          d="M8.6 1.4C9.1 4.1 7.1 5.6 7.1 7.3C7.1 8.4 7.9 9.1 8.8 9.1C9.8 9.1 10.4 8.1 10.6 6.9C12.4 8.2 13.4 9.9 13.4 11.7C13.4 14.4 11.1 15.2 8 15.2C4.9 15.2 2.6 14 2.6 11C2.6 8.2 4.6 5.8 6.3 3.8C7.1 2.9 7.9 2.2 8.6 1.4Z"
          fill="currentColor"
        />
      </svg>
    );
  }
  if (k === 'par') {
    return (
      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
        <path d="M9.8 1.2L3.2 9H7.6L6.2 14.8L12.8 7H8.4L9.8 1.2Z" fill="currentColor" />
      </svg>
    );
  }
  if (k === 'psn') {
    return (
      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
        <circle cx="5.8" cy="10.2" r="3.6" fill="currentColor" />
        <circle cx="11.2" cy="5.6" r="2.6" fill="currentColor" />
        <circle cx="11.6" cy="11.8" r="1.7" fill="currentColor" />
      </svg>
    );
  }
  if (k === 'tox') {
    return (
      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M8 1.6C4.6 1.6 2.2 4.1 2.2 7.3C2.2 9.2 3.1 10.8 4.6 11.7V13.8C4.6 14.3 5 14.7 5.5 14.7H10.5C11 14.7 11.4 14.3 11.4 13.8V11.7C12.9 10.8 13.8 9.2 13.8 7.3C13.8 4.1 11.4 1.6 8 1.6ZM5.8 6.4C6.5 6.4 7.1 7 7.1 7.7C7.1 8.4 6.5 9 5.8 9C5.1 9 4.5 8.4 4.5 7.7C4.5 7 5.1 6.4 5.8 6.4ZM10.2 6.4C10.9 6.4 11.5 7 11.5 7.7C11.5 8.4 10.9 9 10.2 9C9.5 9 8.9 8.4 8.9 7.7C8.9 7 9.5 6.4 10.2 6.4Z"
          fill="currentColor"
        />
      </svg>
    );
  }
  if (k === 'slp') {
    return (
      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
        <path d="M2 3.2H8.4V4.8L4.5 9.2H8.4V11H2V9.4L5.9 5H2V3.2Z" fill="currentColor" />
        <path d="M9.6 7.8H14V9.1L11.4 12.1H14V13.5H9.6V12.2L12.2 9.2H9.6V7.8Z" fill="currentColor" />
      </svg>
    );
  }
  if (k === 'frz') {
    return (
      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
        <path
          d="M8 1.5V14.5M2.4 4.8L13.6 11.2M13.6 4.8L2.4 11.2"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  // Weather
  if (k.includes('sun') || k.includes('desolate')) {
    return (
      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
        <circle cx="8" cy="8" r="3.2" fill="#fde047" />
        <path
          d="M8 1.6v1.8M8 12.6v1.8M1.6 8h1.8M12.6 8h1.8M3.5 3.5l1.3 1.3M11.2 11.2l1.3 1.3M12.5 3.5l-1.3 1.3M4.8 11.2l-1.3 1.3"
          stroke="#fbbf24"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (k.includes('rain') || k.includes('primordial')) {
    return (
      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
        <path d="M5 3.5L3.3 7.4a2 2 0 003.4 0L5 3.5z" fill="#38bdf8" />
        <path d="M10.8 5.2L8.9 9.7a2.3 2.3 0 003.8 0l-1.9-4.5z" fill="#7dd3fc" />
        <path d="M6.8 9.8l-1.2 2.9a1.5 1.5 0 002.4 0l-1.2-2.9z" fill="#bae6fd" />
      </svg>
    );
  }
  if (k.includes('sand')) {
    return (
      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
        <path
          d="M2.2 5.2h8.2a2 2 0 100-4M2.2 8.5h10.4a1.8 1.8 0 110 3.6M2.2 12h6.2"
          stroke="#fcd34d"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (k.includes('hail') || k.includes('snow')) {
    return (
      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
        <path
          d="M8 1.8v12.4M2.6 4.9l10.8 6.2M13.4 4.9L2.6 11.1"
          stroke="#e0f2fe"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
        <circle cx="8" cy="8" r="1.6" fill="#7dd3fc" />
      </svg>
    );
  }
  if (k.includes('deltastream') || k.includes('wind')) {
    return (
      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
        <path
          d="M2 6h8.2a2 2 0 100-4M2 9.5h10.5a1.8 1.8 0 110 3.6M2 12.6h6"
          stroke="#5eead4"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (k.includes('trickroom')) {
    return (
      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M8 1.2L14.8 8L8 14.8L1.2 8L8 1.2ZM8 3.9L3.9 8L8 12.1L12.1 8L8 3.9Z"
          fill="#c084fc"
        />
        <path d="M8 5.9L10.1 8L8 10.1L5.9 8L8 5.9Z" fill="#f5d0fe" />
      </svg>
    );
  }

  // Terrain (strict pure flat silhouettes, zero dark outlines)
  if (k.includes('grass')) {
    return (
      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M2.6 13.4C3.1 6.7 7.2 2.7 13.4 2.3C13 8.5 8.9 12.5 2.6 13.4ZM5.4 11.4L10.9 5.9L9.9 4.9L4.4 10.4L5.4 11.4Z"
          fill="#4ade80"
        />
      </svg>
    );
  }
  if (k.includes('electric')) {
    return (
      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
        <path d="M9.8 1.2L3.2 9H7.6L6.2 14.8L12.8 7H8.4L9.8 1.2Z" fill="#fde047" />
      </svg>
    );
  }
  if (k.includes('psychic')) {
    return (
      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
        <path d="M8 1.2L9.9 6.1L14.8 8L9.9 9.9L8 14.8L6.1 9.9L1.2 8L6.1 6.1L8 1.2Z" fill="#f472b6" />
      </svg>
    );
  }
  if (k.includes('mist')) {
    return (
      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
        <path
          d="M3.8 12.2H12.2A2.6 2.6 0 0 0 12.5 7A3.8 3.8 0 0 0 5.2 6A2.9 2.9 0 0 0 3.8 12.2Z"
          fill="#f9a8d4"
        />
      </svg>
    );
  }

  return null;
}

/**
 * Compact bare flat-vector SVG marking held-item consumption rules (no outer box, zero outline):
 * - 'consumable': Flat amber single-use flame-drop (真正消耗，有库存时战后自动补装)
 * - 'per_battle': Flat emerald auto-restore cycle arrow (每战一次，存活战后自动返还)
 */
export function ItemUsageIcon({
  mode,
  className = 'h-3.5 w-3.5',
}: {
  mode: 'consumable' | 'per_battle';
  className?: string;
}) {
  if (mode === 'consumable') {
    const tip = '消耗品（触发后消耗，背包有库存时战后自动补装）';
    return (
      <span
        title={tip}
        aria-label={tip}
        className={`inline-flex shrink-0 items-center justify-center ${className}`}
      >
        <svg viewBox="0 0 16 16" fill="none" className="h-full w-full">
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M8.5 1.2C9 3.7 7.1 5 7.1 6.6C7.1 7.6 7.8 8.3 8.7 8.3C9.6 8.3 10.2 7.4 10.4 6.2C12.2 7.4 13.2 9.2 13.2 11.1C13.2 13.9 10.9 15 8 15C5.1 15 2.8 13.8 2.8 10.8C2.8 8 4.7 5.6 6.4 3.6C7.1 2.7 7.8 2 8.5 1.2ZM8.1 9.6C7 10.6 6.4 11.4 6.4 12.3C6.4 13.2 7.1 13.8 8 13.8C8.9 13.8 9.6 13.2 9.6 12.3C9.6 11.4 9 10.6 8.1 9.6Z"
            fill="#f59e0b"
          />
        </svg>
      </span>
    );
  }

  const tip = '每战一次（战中触发，存活战后自动返还）';
  return (
    <span
      title={tip}
      aria-label={tip}
      className={`inline-flex shrink-0 items-center justify-center ${className}`}
    >
      <svg viewBox="0 0 16 16" fill="none" className="h-full w-full">
        <path
          d="M12.8 8.4A4.8 4.8 0 1 1 11.4 4.6"
          stroke="#10b981"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <path d="M13.5 1.9V6.1H9.3L13.5 1.9Z" fill="#10b981" />
      </svg>
    </span>
  );
}

/**
 * Crisp flat-vector Poké Ball party-slot indicator for Battle HUD (replaces low-res pixel icon_ball.png).
 */
export function PokeballStatusIcon({
  alive,
  className = 'h-3 w-3',
}: {
  alive: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${alive ? '' : 'opacity-65'} ${className}`}
    >
      <circle cx="12" cy="12" r="11" fill={alive ? '#1e293b' : '#334155'} />
      <path
        d="M2.5 11A9.5 9.5 0 0 1 21.5 11H15.6A3.8 3.8 0 0 0 8.4 11Z"
        fill={alive ? '#ef4444' : '#64748b'}
      />
      <path
        d="M21.5 13A9.5 9.5 0 0 1 2.5 13H8.4A3.8 3.8 0 0 0 15.6 13Z"
        fill={alive ? '#ffffff' : '#475569'}
      />
      <circle cx="12" cy="12" r="2.7" fill={alive ? '#ffffff' : '#94a3b8'} />
    </svg>
  );
}

/**
 * Strict flat-vector Sky-Blue Pokémon Oran Berry (天蓝橙橙果 · 纯平无高光无阴影).
 */
export function BerryFlatIcon({ className = 'h-3 w-3' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`inline-block shrink-0 ${className}`}
    >
      {/* Flat emerald leaf crown + short stem */}
      <path
        d="M11 2.2H13V5.6C15.4 3.4 18.8 3.6 19.6 6.2C17.2 7.4 14.4 7.4 12 6.8C9.6 7.4 6.8 7.4 4.4 6.2C5.2 3.6 8.6 3.4 11 5.6V2.2Z"
        fill="#10b981"
      />
      {/* Flat sky-blue Oran Berry silhouette with clean gap below leaf */}
      <path
        d="M12 8.2C17.2 8.2 20.8 11.2 20.8 15.2C20.8 19.4 17 22.2 12 22.2C7 22.2 3.2 19.4 3.2 15.2C3.2 11.2 6.8 8.2 12 8.2Z"
        fill="#0ea5e9"
      />
    </svg>
  );
}

/**
 * Strict single-tone flat-vector Storage Box (纯平单色储物箱).
 */
export function StorageCrateIcon({ className = 'h-3 w-3' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`inline-block shrink-0 ${className}`}
    >
      <rect x="2.2" y="4" width="19.6" height="4.4" rx="1.6" fill="#475569" />
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M3.8 10.2H20.2V18.8C20.2 20.3 19 21.4 17.5 21.4H6.5C5 21.4 3.8 20.3 3.8 18.8V10.2ZM8.8 13.4C8.1 13.4 7.6 13.9 7.6 14.6C7.6 15.3 8.1 15.8 8.8 15.8H15.2C15.9 15.8 16.4 15.3 16.4 14.6C16.4 13.9 15.9 13.4 15.2 13.4H8.8Z"
        fill="#475569"
      />
    </svg>
  );
}

/**
 * Strict single-tone flat-vector Pokémon 3-Blade Grass Tuft (纯平单色草丛).
 */
export function SafariGrassIcon({ className = 'h-3 w-3' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`inline-block shrink-0 ${className}`}
    >
      <path
        d="M12 3.2C13.6 7.5 14.4 11.4 14.2 15.2C15.7 11.8 17.9 9.2 20.8 7.8C19.6 12.6 18.2 16.8 16.8 20.4H7.2C5.8 16.8 4.4 12.6 3.2 7.8C6.1 9.2 8.3 11.8 9.8 15.2C9.6 11.4 10.4 7.5 12 3.2Z"
        fill="#10b981"
      />
    </svg>
  );
}

/**
 * Bare flat single-color status icon (NO circular disc / NO capsule) so status never confuses with circular type icons.
 */
export function BareStatusIcon({
  status,
  className = 'h-3.5 w-3.5',
}: {
  status: string;
  className?: string;
}) {
  const k = status.toLowerCase();
  if (k === 'brn') {
    return (
      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className={`inline-block shrink-0 ${className}`}>
        <path
          d="M8.6 1.4C9.1 4.1 7.1 5.6 7.1 7.3C7.1 8.4 7.9 9.1 8.8 9.1C9.8 9.1 10.4 8.1 10.6 6.9C12.4 8.2 13.4 9.9 13.4 11.7C13.4 14.4 11.1 15.2 8 15.2C4.9 15.2 2.6 14 2.6 11C2.6 8.2 4.6 5.8 6.3 3.8C7.1 2.9 7.9 2.2 8.6 1.4Z"
          fill="#f97316"
        />
      </svg>
    );
  }
  if (k === 'par') {
    return (
      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className={`inline-block shrink-0 ${className}`}>
        <path d="M9.8 1.2L3.2 9H7.6L6.2 14.8L12.8 7H8.4L9.8 1.2Z" fill="#eab308" />
      </svg>
    );
  }
  if (k === 'psn') {
    return (
      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className={`inline-block shrink-0 ${className}`}>
        <circle cx="5.8" cy="10.2" r="3.6" fill="#9333ea" />
        <circle cx="11.2" cy="5.6" r="2.6" fill="#9333ea" />
        <circle cx="11.6" cy="11.8" r="1.7" fill="#9333ea" />
      </svg>
    );
  }
  if (k === 'tox') {
    return (
      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className={`inline-block shrink-0 ${className}`}>
        {/* Flat bio-skull silhouette to clearly distinguish Badly Poisoned from Poison */}
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M8 1.6C4.6 1.6 2.2 4.1 2.2 7.3C2.2 9.2 3.1 10.8 4.6 11.7V13.8C4.6 14.3 5 14.7 5.5 14.7H10.5C11 14.7 11.4 14.3 11.4 13.8V11.7C12.9 10.8 13.8 9.2 13.8 7.3C13.8 4.1 11.4 1.6 8 1.6ZM5.8 6.4C6.5 6.4 7.1 7 7.1 7.7C7.1 8.4 6.5 9 5.8 9C5.1 9 4.5 8.4 4.5 7.7C4.5 7 5.1 6.4 5.8 6.4ZM10.2 6.4C10.9 6.4 11.5 7 11.5 7.7C11.5 8.4 10.9 9 10.2 9C9.5 9 8.9 8.4 8.9 7.7C8.9 7 9.5 6.4 10.2 6.4Z"
          fill="#a21caf"
        />
      </svg>
    );
  }
  if (k === 'slp') {
    return (
      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className={`inline-block shrink-0 ${className}`}>
        {/* Flat bold 'Zz' sleep glyph (distinct from Night Moon & circular types) */}
        <path d="M2 3.2H8.4V4.8L4.5 9.2H8.4V11H2V9.4L5.9 5H2V3.2Z" fill="#64748b" />
        <path d="M9.6 7.8H14V9.1L11.4 12.1H14V13.5H9.6V12.2L12.2 9.2H9.6V7.8Z" fill="#64748b" />
      </svg>
    );
  }
  if (k === 'frz') {
    return (
      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className={`inline-block shrink-0 ${className}`}>
        <path
          d="M8 1.5V14.5M2.4 4.8L13.6 11.2M13.6 4.8L2.4 11.2"
          stroke="#0284c7"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  return null;
}

/**
 * Strict pure flat-vector Solid Crown (地图冠军进度 · 实心扁平皇冠).
 */
export function FlatCrownIcon({ className = 'h-3 w-3' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`inline-block shrink-0 ${className}`}
    >
      <path d="M2.6 18L4.5 6.8L9.2 11.6L12 4.8L14.8 11.6L19.5 6.8L21.4 18H2.6Z" fill="currentColor" />
      <rect x="3.4" y="19.6" width="17.2" height="2.4" rx="1.2" fill="currentColor" />
    </svg>
  );
}

/**
 * Strict pure flat-vector Omamori Charm Talisman (护符 · 实心扁平御守，不与闪光星混淆).
 */
export function CharmFlatIcon({ className = 'h-3 w-3' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`inline-block shrink-0 ${className}`}
    >
      {/* Solid octagonal talisman pouch with clean tie band & diamond cutout */}
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M7.6 2.6H16.4L19.4 6.2V19C19.4 20.4 18.3 21.5 17 21.5H7C5.7 21.5 4.6 20.4 4.6 19V6.2L7.6 2.6ZM7.2 6.6H16.8V8.5H7.2V6.6ZM12 10.6L15.4 14.4L12 18.2L8.6 14.4L12 10.6Z"
        fill="#10b981"
      />
    </svg>
  );
}

/**
 * Strict pure flat-vector Solid Skull (诅咒 · 实心扁平骷髅).
 */
export function CurseFlatIcon({ className = 'h-3 w-3' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`inline-block shrink-0 ${className}`}
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2C6.8 2 3 5.8 3 10.8C3 13.7 4.4 16.2 6.8 17.6V20.6C6.8 21.4 7.4 22 8.2 22H15.8C16.6 22 17.2 21.4 17.2 20.6V17.6C19.6 16.2 21 13.7 21 10.8C21 5.8 17.2 2 12 2ZM8.5 9.6C9.7 9.6 10.6 10.5 10.6 11.7C10.6 12.9 9.7 13.8 8.5 13.8C7.3 13.8 6.4 12.9 6.4 11.7C6.4 10.5 7.3 9.6 8.5 9.6ZM15.5 9.6C16.7 9.6 17.6 10.5 17.6 11.7C17.6 12.9 16.7 13.8 15.5 13.8C14.3 13.8 13.4 12.9 13.4 11.7C13.4 10.5 14.3 9.6 15.5 9.6ZM10.8 18.2H13.2V20.4H10.8V18.2Z"
        fill="#e11d48"
      />
    </svg>
  );
}

/**
 * Crisp flat-vector Solid Player Silhouette (本人身份标, no checkmark).
 */
export function SelfPlayerIcon({ className = 'h-3 w-3' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`inline-block shrink-0 ${className}`}
    >
      <circle cx="12" cy="8.2" r="4.4" fill="currentColor" />
      <path
        d="M4.2 20.6C4.2 16.2 7.6 13.8 12 13.8C16.4 13.8 19.8 16.2 19.8 20.6C19.8 21.4 19.1 22 18.3 22H5.7C4.9 22 4.2 21.4 4.2 20.6Z"
        fill="currentColor"
      />
    </svg>
  );
}

/**
 * Crisp flat-vector Medicine cross disc (replaces single-char '药' in Route & Bag summaries).
 */
export function MedicineFlatIcon({ className = 'h-3 w-3' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`inline-block shrink-0 ${className}`}
    >
      <circle cx="12" cy="12" r="11" fill="#10b981" />
      <path d="M10 6.5H14V10H17.5V14H14V17.5H10V14H6.5V10H10Z" fill="#ffffff" />
    </svg>
  );
}

/**
 * Crisp flat-vector Patch Mode emblem (补丁改版标识):
 * - 'glyph' (default): monochrome currentColor faceted hexagon with 4-point revision star cutout.
 * - 'badge': vivid violet-indigo crystal medallion with white 4-point star & gold accent dot.
 */
export function PatchModeIcon({
  variant = 'glyph',
  className = 'h-3 w-3',
}: {
  variant?: 'glyph' | 'badge';
  className?: string;
}) {
  const uid = useId().replace(/:/g, '');
  if (variant === 'badge') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className={`inline-block shrink-0 ${className}`}
      >
        <defs>
          <linearGradient id={`patch-bg-${uid}`} x1="3" y1="2" x2="21" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#a855f7" />
            <stop offset="55%" stopColor="#7c3aed" />
            <stop offset="100%" stopColor="#4f46e5" />
          </linearGradient>
        </defs>
        <path
          d="M12 1.8L21.2 7.1V16.9L12 22.2L2.8 16.9V7.1L12 1.8Z"
          fill={`url(#patch-bg-${uid})`}
          stroke="#ffffff"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <path
          d="M12 5.4L13.7 10.3L18.6 12L13.7 13.7L12 18.6L10.3 13.7L5.4 12L10.3 10.3L12 5.4Z"
          fill="#ffffff"
        />
        <circle cx="17.3" cy="6.8" r="1.45" fill="#fde047" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`inline-block shrink-0 ${className}`}
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 1.8L21 7V17L12 22.2L3 17V7L12 1.8ZM12 6.2L13.5 10.5L17.8 12L13.5 13.5L12 17.8L10.5 13.5L6.2 12L10.5 10.5L12 6.2Z"
        fill="currentColor"
      />
    </svg>
  );
}
