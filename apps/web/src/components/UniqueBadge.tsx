import { useId } from 'react';
import { UNIQUE_RARITY_STYLE_MAP } from '@rogue/core';
import type { UniqueMonRarity } from '@rogue/shared';

interface UniqueIconProps {
  rarity?: UniqueMonRarity;
  className?: string;
  label?: string;
}

const PRISM_PALETTE: Record<
  Exclude<UniqueMonRarity, 'EXOTIC'>,
  { top: string; mid: string; deep: string; stroke: string; core: string; glow: string }
> = {
  COMMON: {
    top: '#99f6e4',
    mid: '#14b8a6',
    deep: '#0f766e',
    stroke: '#115e59',
    core: '#ecfeff',
    glow: 'rgba(20,184,166,0.52)',
  },
  RARE: {
    top: '#bae6fd',
    mid: '#0ea5e9',
    deep: '#0369a1',
    stroke: '#0c4a6e',
    core: '#f0f9ff',
    glow: 'rgba(14,165,233,0.55)',
  },
  EPIC: {
    top: '#e9d5ff',
    mid: '#8b5cf6',
    deep: '#6d28d9',
    stroke: '#4c1d95',
    core: '#faf5ff',
    glow: 'rgba(139,92,246,0.58)',
  },
};

/**
 * Dedicated vector emblems for Unique (Hexagonal Gene Prism) and Exotic (Dimensional Rift Vortex).
 * Both silhouettes and palettes are intentionally distinct from ShinyIcon's golden 4-point sparkles.
 */
export function UniqueIcon({
  rarity = 'EXOTIC',
  className = 'h-3.5 w-3.5',
  label,
}: UniqueIconProps) {
  const uid = useId().replace(/:/g, '');
  const meta = UNIQUE_RARITY_STYLE_MAP[rarity] ?? UNIQUE_RARITY_STYLE_MAP.EXOTIC;
  const ariaLabel = label ?? meta.labelZh;

  if (rarity === 'EXOTIC') {
    const ringGradId = `exotic-ring-${uid}`;
    const orbGradId = `exotic-orb-${uid}`;
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        role="img"
        aria-label={ariaLabel}
        className={`inline-block shrink-0 ${className}`}
        style={{ filter: 'drop-shadow(0 0 3.5px rgba(225,29,72,0.55))' }}
      >
        <defs>
          <linearGradient id={ringGradId} x1="2" y1="18" x2="22" y2="6" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#a855f7" />
            <stop offset="50%" stopColor="#f43f5e" />
            <stop offset="100%" stopColor="#fda4af" />
          </linearGradient>
          <radialGradient id={orbGradId} cx="46%" cy="44%" r="58%">
            <stop offset="0%" stopColor="#e0f2fe" />
            <stop offset="32%" stopColor="#38bdf8" />
            <stop offset="68%" stopColor="#e11d48" />
            <stop offset="100%" stopColor="#581c87" />
          </radialGradient>
        </defs>
        {/* Back arc of tilted dimensional rift ring */}
        <path
          d="M3.1 16.6C1.7 14.2 4.6 10.1 9.6 7.4C14.6 4.7 19.7 4.4 21.0 6.8"
          stroke={`url(#${ringGradId})`}
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        {/* Central dimensional portal aperture */}
        <circle
          cx="12"
          cy="12"
          r="5.6"
          fill={`url(#${orbGradId})`}
          stroke="#4c0519"
          strokeWidth="1.05"
        />
        {/* Inner vortex swirl crescent */}
        <path
          d="M9.3 10.4C10.4 8.8 13.1 8.5 14.5 9.8C15.6 10.9 15.1 13.2 13.4 14.0"
          stroke="#e0f2fe"
          strokeWidth="1.25"
          strokeLinecap="round"
          opacity="0.9"
        />
        {/* Front overlapping arc of tilted rift ring */}
        <path
          d="M21.0 6.8C22.3 9.2 19.4 13.5 14.4 16.3C9.4 19.0 4.4 19.0 3.1 16.6"
          stroke={`url(#${ringGradId})`}
          strokeWidth="2.35"
          strokeLinecap="round"
        />
        {/* Luminous dimensional singularity center */}
        <circle cx="11.8" cy="11.9" r="1.5" fill="#ffffff" />
        {/* Orbiting rift mote (circular, distinct from star shapes) */}
        <circle cx="19.6" cy="5.6" r="1.45" fill="#fda4af" stroke="#881337" strokeWidth="0.7" />
      </svg>
    );
  }

  const pal = PRISM_PALETTE[rarity] ?? PRISM_PALETTE.COMMON;
  const hexGradId = `unique-hex-${uid}`;
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      role="img"
      aria-label={ariaLabel}
      className={`inline-block shrink-0 ${className}`}
      style={{ filter: `drop-shadow(0 0 3px ${pal.glow})` }}
    >
      <defs>
        <linearGradient id={hexGradId} x1="4" y1="3" x2="20" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={pal.top} />
          <stop offset="52%" stopColor={pal.mid} />
          <stop offset="100%" stopColor={pal.deep} />
        </linearGradient>
      </defs>
      {/* Outer beveled hexagonal prism */}
      <path
        d="M12 2.2L20.4 7.1V16.9L12 21.8L3.6 16.9V7.1L12 2.2Z"
        fill={`url(#${hexGradId})`}
        stroke={pal.stroke}
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      {/* Upper specular prism facet */}
      <path
        d="M12 2.8L19.8 7.3L12 11.4L4.2 7.3L12 2.8Z"
        fill="#ffffff"
        opacity="0.28"
      />
      {/* Inner faceted gene crystal core */}
      <path
        d="M12 6.8L16.3 12L12 17.2L7.7 12L12 6.8Z"
        fill={pal.core}
        stroke={pal.stroke}
        strokeWidth="0.95"
        strokeLinejoin="round"
      />
      {/* Central gene axis line */}
      <path d="M12 8.7V15.3" stroke={pal.mid} strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

interface UniqueBadgeProps {
  rarity?: UniqueMonRarity;
  compact?: boolean;
  /** Default true: render crisp icon-only emblem. Set false for labeled pills in tier legends. */
  iconOnly?: boolean;
  iconClassName?: string;
  className?: string;
}

export function UniqueBadge({
  rarity = 'EXOTIC',
  compact = false,
  iconOnly = true,
  iconClassName,
  className = '',
}: UniqueBadgeProps) {
  const meta = UNIQUE_RARITY_STYLE_MAP[rarity] ?? UNIQUE_RARITY_STYLE_MAP.EXOTIC;
  if (iconOnly) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center leading-none ${className}`}
        title={meta.labelZh}
        aria-label={meta.labelZh}
      >
        <UniqueIcon
          rarity={rarity}
          className={iconClassName ?? (compact ? 'h-3.5 w-3.5' : 'h-4 w-4')}
          label={meta.labelZh}
        />
      </span>
    );
  }
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-0.5 rounded px-1.5 py-0.5 font-black leading-none ${
        compact ? 'text-[8.5px]' : 'text-[9.5px]'
      } ${meta.pillClass} ${className}`}
      title={meta.labelZh}
    >
      <UniqueIcon
        rarity={rarity}
        className={iconClassName ?? (compact ? 'h-2.5 w-2.5' : 'h-3 w-3')}
        label={meta.labelZh}
      />
      <span>{compact ? meta.shortZh : meta.labelZh}</span>
    </span>
  );
}
