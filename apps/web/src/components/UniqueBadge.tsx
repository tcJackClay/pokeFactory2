import { UNIQUE_RARITY_STYLE_MAP } from '@rogue/core';
import type { UniqueMonRarity } from '@rogue/shared';

interface UniqueBadgeProps {
  rarity?: UniqueMonRarity;
  compact?: boolean;
  className?: string;
}

export function UniqueBadge({ rarity = 'EXOTIC', compact = false, className = '' }: UniqueBadgeProps) {
  const meta = UNIQUE_RARITY_STYLE_MAP[rarity] ?? UNIQUE_RARITY_STYLE_MAP.EXOTIC;
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-0.5 rounded px-1.5 py-0.5 font-black leading-none ${
        compact ? 'text-[8.5px]' : 'text-[9.5px]'
      } ${meta.pillClass} ${className}`}
      title={meta.labelZh}
    >
      <span aria-hidden="true">✦</span>
      <span>{compact ? meta.shortZh : meta.labelZh}</span>
    </span>
  );
}
