import { getExoticTraitLabel, isChristmasUniqueId, UNIQUE_RARITY_STYLE_MAP } from '@rogue/core';
import type { UniqueMonRarity } from '@rogue/shared';

interface UniqueIconProps {
  rarity?: UniqueMonRarity;
  className?: string;
  label?: string;
}

/**
 * Unified 4-tier geometric prism progression (`COMMON` -> `RARE` -> `EPIC` -> `EXOTIC`):
 * All 4 tiers share a clean flat-vector white diamond gene core while escalating outer geometry
 * (4-side single -> 4-side nested -> 6-side hexagon -> 8-point octagram).
 * Strictly zero dark outlines, zero gradients, zero blurry glow, and polygonal silhouettes
 * naturally distinguish rarity badges from circular Pokémon type icons and twin-star ShinyIcon.
 */
export function UniqueIcon({
  rarity = 'EXOTIC',
  className = 'h-3.5 w-3.5',
  label,
}: UniqueIconProps) {
  const meta = UNIQUE_RARITY_STYLE_MAP[rarity] ?? UNIQUE_RARITY_STYLE_MAP.EXOTIC;
  const ariaLabel = label ?? meta.labelZh;

  if (rarity === 'EXOTIC') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        role="img"
        aria-label={ariaLabel}
        className={`inline-block shrink-0 ${className}`}
      >
        {/* Tier 4: Crimson 8-point faceted super-prism (octagram) */}
        <path
          d="M12 1L15.2 4.2H19.8V8.8L23 12L19.8 15.2V19.8H15.2L12 23L8.8 19.8H4.2V15.2L1 12L4.2 8.8V4.2H8.8Z"
          fill="#e11d48"
        />
        <path d="M12 5.2L17.4 12L12 18.8L6.6 12Z" fill="#ffffff" />
        <path d="M12 8.8L14.5 12L12 15.2L9.5 12Z" fill="#e11d48" />
      </svg>
    );
  }

  if (rarity === 'EPIC') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        role="img"
        aria-label={ariaLabel}
        className={`inline-block shrink-0 ${className}`}
      >
        {/* Tier 3: Vivid purple hexagonal prism */}
        <path d="M12 1.2L21.4 6.6V17.4L12 22.8L2.6 17.4V6.6Z" fill="#9333ea" />
        <path d="M12 5.5L17 12L12 18.5L7 12Z" fill="#ffffff" />
        <path d="M12 9L14.3 12L12 15L9.7 12Z" fill="#9333ea" />
      </svg>
    );
  }

  if (rarity === 'RARE') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        role="img"
        aria-label={ariaLabel}
        className={`inline-block shrink-0 ${className}`}
      >
        {/* Tier 2: Royal blue nested double rhombus */}
        <path d="M12 1.6L22.4 12L12 22.4L1.6 12Z" fill="#2563eb" />
        <path d="M12 5.4L18.6 12L12 18.6L5.4 12Z" fill="#ffffff" />
        <path d="M12 8.4L15.6 12L12 15.6L8.4 12Z" fill="#2563eb" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      role="img"
      aria-label={ariaLabel}
      className={`inline-block shrink-0 ${className}`}
    >
      {/* Tier 1: Emerald single rhombus */}
      <path d="M12 2L22 12L12 22L2 12Z" fill="#10b981" />
      <path d="M12 7.2L16.8 12L12 16.8L7.2 12Z" fill="#ffffff" />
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

interface ExoticTraitTagProps {
  source?:
    | string
    | {
        exoticTemplateId?: string | null;
        uniqueId?: string | null;
        id?: string | null;
      }
    | null;
  label?: string | null;
  compact?: boolean;
  className?: string;
}

/**
 * Independent 2-4 char Exotic trait/theme pill rendered outside the Pokémon's species name
 * so evolved Exotics always display their true species name alongside their curated trait.
 */
export function ExoticTraitTag({
  source,
  label,
  compact = false,
  className = '',
}: ExoticTraitTagProps) {
  const resolved = label || getExoticTraitLabel(source);
  if (!resolved) return null;
  const rawId =
    typeof source === 'string'
      ? source
      : source?.exoticTemplateId ?? source?.uniqueId ?? source?.id ?? '';
  const isSeasonal = isChristmasUniqueId(rawId);
  const toneCls = isSeasonal
    ? 'bg-[#15803d]/15 text-[#166534] dark:bg-emerald-500/20 dark:text-emerald-300'
    : 'bg-rose-500/14 text-rose-700 dark:bg-rose-500/22 dark:text-rose-300';
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded px-1 font-black leading-tight ${
        compact ? 'text-[9px]' : 'py-0.5 text-[10px]'
      } ${toneCls} ${className}`}
    >
      {resolved}
    </span>
  );
}
