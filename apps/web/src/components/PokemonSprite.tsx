import { useMemo, useState } from 'react';
import type { SpriteVariant } from '@rogue/assets/client';
import { withBase } from '../utils/basePath';
import {
  getCachedSpriteUrls,
  markSpriteResolved,
  markSpriteUrlFailed,
} from '../utils/spriteCache';

const SEASONAL_COSTUME_SPRITE_SPECIES: Record<string, string> = {
  xmas_snorlax: 'snorlax',
  xmas_stantler: 'stantler',
  xmas_pikachu: 'pikachu',
};

interface PokemonSpriteProps {
  speciesId: string;
  dexNum?: number;
  shiny?: boolean;
  costumeId?: string | null;
  variant?: SpriteVariant;
  priority?: 'eager' | 'lazy';
  alt?: string;
  draggable?: boolean;
  hideFallbackDex?: boolean;
  className?: string;
}

export function PokemonSprite({
  speciesId,
  dexNum,
  shiny = false,
  costumeId,
  variant = 'sky-gen9',
  priority = 'lazy',
  alt,
  draggable,
  hideFallbackDex = false,
  className = 'h-20 w-20 object-contain',
}: PokemonSpriteProps) {
  const normSpecies = speciesId.toLowerCase().replace(/[^a-z0-9]/g, '');
  const expectedSpecies = costumeId ? SEASONAL_COSTUME_SPRITE_SPECIES[costumeId] : undefined;
  const seasonalKey =
    costumeId && expectedSpecies && normSpecies === expectedSpecies ? costumeId : null;
  const seasonalUrl = seasonalKey
    ? withBase(`/events/sprites/${seasonalKey}${shiny ? '_shiny' : ''}.png`)
    : null;
  const isBackVariant =
    variant === 'sky-gen9-back' || variant === 'gen5-back' || variant === 'ani-back';

  const { cacheKey, urls } = useMemo(() => {
    const base = getCachedSpriteUrls({ speciesId, dexNum, shiny, variant });
    if (!seasonalUrl) return base;
    return {
      cacheKey: `${seasonalKey}:${shiny ? 's' : 'n'}:${variant}`,
      urls: [seasonalUrl, ...base.urls],
    };
  }, [speciesId, dexNum, shiny, variant, seasonalUrl, seasonalKey]);

  // Pair attempt index with cacheKey synchronously to eliminate 1-frame stale-index flicker
  const [attempt, setAttempt] = useState<{ key: string; idx: number }>(() => ({
    key: cacheKey,
    idx: 0,
  }));
  const urlIndex = attempt.key === cacheKey ? attempt.idx : 0;
  const currentUrl = urls[urlIndex];

  if (!currentUrl) {
    return (
      <div
        className={`flex items-center justify-center rounded-lg bg-slate-800/80 text-xs font-black text-slate-400 ${className}`}
      >
        {hideFallbackDex ? '?' : `#${dexNum ?? '?'}`}
      </div>
    );
  }

  const usingSeasonalSprite = Boolean(seasonalUrl && currentUrl === seasonalUrl);
  const isPixel = usingSeasonalSprite || (variant !== 'official' && !currentUrl.includes('official-artwork'));

  return (
    <img
      src={currentUrl}
      alt={alt ?? speciesId}
      draggable={draggable}
      loading={priority}
      decoding="async"
      onLoad={() => markSpriteResolved(cacheKey, currentUrl)}
      onError={() => {
        markSpriteUrlFailed(currentUrl);
        setAttempt({ key: cacheKey, idx: urlIndex + 1 });
      }}
      className={`${className} ${isPixel ? 'pixelated' : ''} ${
        usingSeasonalSprite && isBackVariant ? '-scale-x-100' : ''
      }`}
    />
  );
}
