import { useMemo, useState } from 'react';
import type { SpriteVariant } from '@rogue/assets/client';
import {
  getCachedSpriteUrls,
  markSpriteResolved,
  markSpriteUrlFailed,
} from '../utils/spriteCache';

interface PokemonSpriteProps {
  speciesId: string;
  dexNum?: number;
  shiny?: boolean;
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
  variant = 'sky-gen9',
  priority = 'lazy',
  alt,
  draggable,
  hideFallbackDex = false,
  className = 'h-20 w-20 object-contain',
}: PokemonSpriteProps) {
  const { cacheKey, urls } = useMemo(
    () => getCachedSpriteUrls({ speciesId, dexNum, shiny, variant }),
    [speciesId, dexNum, shiny, variant]
  );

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

  const isPixel = variant !== 'official' && !currentUrl.includes('official-artwork');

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
      className={`${className} ${isPixel ? 'pixelated' : ''}`}
    />
  );
}
